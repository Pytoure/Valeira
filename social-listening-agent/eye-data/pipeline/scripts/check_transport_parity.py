#!/usr/bin/env python3
"""Compare SSE and NAT transport behavior for the same pipeline topic.

Run this only after both backends are already serving:

  1. uvicorn pipeline.app:app --port 8000
  2. nat serve --config_file nat_config.yaml --port 8001

The script checks:
  - coarse step progression
  - completion vs. error behavior
  - persisted session/results presence when DATABASE_URL is configured

It does not try to prove content-level equality. The NAT wrapper currently
returns a final assistant summary, while the raw SSE backend focuses on
pipeline events and persisted artifacts.
"""

from __future__ import annotations

import argparse
import asyncio
import ast
import html
import json
import sys
import uuid
from dataclasses import dataclass, field
from typing import Any

import httpx
import websockets

from pipeline.config import settings
from pipeline.db import event_repo, results_repo, session_repo


def _normalize_pipeline_step(raw: str) -> str | None:
    if raw in {
        "plan",
        "search",
        "collect",
        "rank",
        "analyze_posts",
        "synthesize_narratives",
        "compose_brief",
        "render",
        "ready",
    }:
        return raw

    aliases = {
        "analyze": "analyze_posts",
        "synthesize": "synthesize_narratives",
        "persist": "ready",
        "scrape": "collect",
        "extract": "collect",
        "link": "analyze_posts",
        "cluster": "synthesize_narratives",
    }
    return aliases.get(raw)


def _append_step(steps: list[str], step: str | None) -> None:
    if not step:
        return
    if steps and steps[-1] == step:
        return
    steps.append(step)


def _parse_sse_message(raw: str) -> tuple[str, Any] | None:
    event = "message"
    data_lines: list[str] = []

    for line in raw.split("\n"):
        if line.startswith("event:"):
            event = line.split(":", 1)[1].strip() or "message"
            continue
        if line.startswith("data:"):
            data_lines.append(line.split(":", 1)[1].strip())

    data_text = "\n".join(data_lines)
    if not data_text:
        return None

    try:
        payload = json.loads(data_text)
    except json.JSONDecodeError:
        payload = data_text
    return event, payload


def _parse_nat_record(value: Any) -> dict[str, Any] | None:
    if isinstance(value, dict):
        return value
    if isinstance(value, str):
        try:
            parsed = json.loads(value)
        except json.JSONDecodeError:
            return None
        return parsed if isinstance(parsed, dict) else None
    return None


def _extract_nat_text(value: Any) -> str:
    if isinstance(value, str):
        return value
    if not isinstance(value, dict):
        return ""
    if isinstance(value.get("text"), str):
        return value["text"]
    if isinstance(value.get("payload"), str):
        return value["payload"]
    if isinstance(value.get("output"), str):
        return value["output"]
    try:
        return json.dumps(value)
    except Exception:
        return ""


def _parse_nat_python_payload(value: Any) -> dict[str, Any] | None:
    if not isinstance(value, str):
        return None

    normalized = html.unescape(value)
    marker = "payload="
    start = normalized.find(marker)
    if start < 0:
        return None

    brace_start = normalized.find("{", start)
    if brace_start < 0:
        return None

    depth = 0
    for idx in range(brace_start, len(normalized)):
        char = normalized[idx]
        if char == "{":
            depth += 1
        elif char == "}":
            depth -= 1
            if depth == 0:
                payload_text = normalized[brace_start:idx + 1]
                try:
                    parsed = ast.literal_eval(payload_text)
                except (SyntaxError, ValueError):
                    return None
                return parsed if isinstance(parsed, dict) else None

    return None


def _merge_nat_response_text(current: str, next_chunk: str, status: str | None) -> str:
    if not next_chunk:
        return current
    if not current:
        return next_chunk
    if status == "completed" and next_chunk.startswith(current):
        return next_chunk
    return f"{current}{next_chunk}"


@dataclass
class PersistedSummary:
    status: str | None = None
    step: str | None = None
    progress: float | None = None
    events: int = 0
    posts: int = 0
    analyses: int = 0
    narratives: int = 0
    has_brief: bool = False


@dataclass
class StreamSummary:
    transport: str
    session_id: str | None = None
    topic: str | None = None
    steps: list[str] = field(default_factory=list)
    done: bool = False
    error: str | None = None
    final_text: str = ""
    raw_events: int = 0
    persisted: PersistedSummary | None = None


async def _collect_sse(topic: str, narrative_count: int, sse_url: str, timeout_sec: float) -> StreamSummary:
    summary = StreamSummary(transport="sse", topic=topic)
    timeout = httpx.Timeout(timeout=None, connect=10.0)

    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            async with client.stream(
                "POST",
                sse_url,
                headers={"content-type": "application/json"},
                json={"topic": topic, "narrative_count": narrative_count},
            ) as response:
                response.raise_for_status()
                buffer = ""

                async with asyncio.timeout(timeout_sec):
                    async for chunk in response.aiter_text():
                        buffer += chunk.replace("\r\n", "\n")
                        while "\n\n" in buffer:
                            raw, buffer = buffer.split("\n\n", 1)
                            if not raw.strip():
                                continue
                            parsed = _parse_sse_message(raw)
                            if not parsed:
                                continue

                            event, payload = parsed
                            summary.raw_events += 1

                            if event == "session" and isinstance(payload, dict):
                                if isinstance(payload.get("session_id"), str):
                                    summary.session_id = payload["session_id"]
                                if isinstance(payload.get("topic"), str):
                                    summary.topic = payload["topic"]
                                continue

                            if event in {"progress", "step"} and isinstance(payload, dict):
                                _append_step(
                                    summary.steps,
                                    _normalize_pipeline_step(str(payload.get("step") or "")),
                                )
                                continue

                            if event == "done":
                                summary.done = True
                                _append_step(summary.steps, "ready")
                                return summary

                            if event in {"error", "blocked"}:
                                if isinstance(payload, dict):
                                    summary.error = str(
                                        payload.get("error") or payload.get("message") or payload.get("reason") or event
                                    )
                                else:
                                    summary.error = str(payload)
                                return summary
    except TimeoutError:
        summary.error = f"SSE timed out after {timeout_sec:.0f}s"
        return summary

    return summary


async def _collect_nat(topic: str, nat_ws_url: str, timeout_sec: float) -> StreamSummary:
    summary = StreamSummary(transport="nat_websocket", topic=topic)
    conversation_id = str(uuid.uuid4())
    message_id = str(uuid.uuid4())

    try:
        async with websockets.connect(nat_ws_url, open_timeout=10.0, close_timeout=5.0, max_size=None) as ws:
            await ws.send(
                json.dumps(
                    {
                        "type": "user_message",
                        "schema_type": "generate_stream",
                        "id": message_id,
                        "conversation_id": conversation_id,
                        "content": {
                            "messages": [
                                {
                                    "role": "user",
                                    "content": [
                                        {
                                            "type": "text",
                                            "text": topic,
                                        }
                                    ],
                                }
                            ]
                        },
                    }
                )
            )

            async with asyncio.timeout(timeout_sec):
                while True:
                    raw = await ws.recv()
                    payload = json.loads(raw)
                    summary.raw_events += 1
                    message_type = str(payload.get("type") or "")

                    if message_type == "system_intermediate_message":
                        content = _parse_nat_record(payload.get("content"))
                        payload_record = _parse_nat_record(content.get("payload")) if content else None
                        if payload_record is None and content is not None:
                            payload_record = _parse_nat_python_payload(content.get("payload"))
                        payload_record = payload_record or content or {}

                        kind = payload_record.get("kind")
                        status = payload_record.get("status")

                        if kind == "workflow":
                            if isinstance(payload_record.get("session_id"), str):
                                summary.session_id = payload_record["session_id"]
                            if isinstance(payload_record.get("topic"), str):
                                summary.topic = payload_record["topic"]
                            if status == "completed":
                                _append_step(
                                    summary.steps,
                                    _normalize_pipeline_step(str(payload_record.get("step") or "ready")),
                                )
                        elif kind == "stage" and status == "started":
                            _append_step(
                                summary.steps,
                                _normalize_pipeline_step(str(payload_record.get("step") or "")),
                            )
                        continue

                    if message_type == "system_response_message":
                        summary.final_text = _merge_nat_response_text(
                            summary.final_text,
                            _extract_nat_text(payload.get("content")),
                            str(payload.get("status") or ""),
                        )
                        if payload.get("status") in {"complete", "completed"}:
                            summary.done = True
                            _append_step(summary.steps, "ready")
                            return summary
                        continue

                    if message_type == "error_message":
                        content = payload.get("content")
                        if isinstance(content, dict):
                            summary.error = str(content.get("message") or payload.get("error") or "nat error")
                        else:
                            summary.error = str(payload.get("error") or "nat error")
                        return summary
    except TimeoutError:
        summary.error = f"NAT websocket timed out after {timeout_sec:.0f}s"
        return summary
    except websockets.exceptions.ConnectionClosed as exc:
        reason = exc.reason or "-"
        summary.error = f"NAT websocket closed before completion (code={exc.code}, reason={reason})"
        return summary

    return summary


async def _load_persisted(session_id: str | None) -> PersistedSummary | None:
    if not session_id or not settings.database_url:
        return None

    session = await session_repo.get_session(session_id)
    if not session:
        return None

    results = await results_repo.get_results(session_id)
    events = await event_repo.list_events(session_id, limit=600)

    persisted = PersistedSummary(
        status=str(session.get("status") or ""),
        step=str(session.get("step") or ""),
        progress=float(session.get("progress") or 0),
        events=len(events),
    )

    if results:
        persisted.posts = len(results.get("posts") or [])
        persisted.analyses = len(results.get("analyses") or [])
        persisted.narratives = len(results.get("narratives") or [])
        persisted.has_brief = bool(results.get("brief"))

    return persisted


def _format_summary(summary: StreamSummary) -> str:
    lines = [
        f"[{summary.transport}]",
        f"  session_id: {summary.session_id or '-'}",
        f"  topic: {summary.topic or '-'}",
        f"  raw_events: {summary.raw_events}",
        f"  steps: {' -> '.join(summary.steps) if summary.steps else '-'}",
        f"  done: {'yes' if summary.done else 'no'}",
        f"  error: {summary.error or '-'}",
    ]

    if summary.transport == "nat_websocket":
        lines.append(f"  final_text_chars: {len(summary.final_text.strip())}")

    if summary.persisted:
        lines.extend(
            [
                f"  db.status: {summary.persisted.status or '-'}",
                f"  db.step: {summary.persisted.step or '-'}",
                f"  db.progress: {summary.persisted.progress if summary.persisted.progress is not None else '-'}",
                f"  db.events: {summary.persisted.events}",
                f"  db.posts: {summary.persisted.posts}",
                f"  db.analyses: {summary.persisted.analyses}",
                f"  db.narratives: {summary.persisted.narratives}",
                f"  db.has_brief: {'yes' if summary.persisted.has_brief else 'no'}",
            ]
        )
    else:
        lines.append("  db: skipped")

    return "\n".join(lines)


def _compare_summaries(sse: StreamSummary, nat: StreamSummary, *, strict_db_counts: bool) -> tuple[list[str], list[str]]:
    errors: list[str] = []
    warnings: list[str] = []

    if sse.error:
        errors.append(f"SSE failed: {sse.error}")
    if nat.error:
        errors.append(f"NAT failed: {nat.error}")

    if not sse.done:
        errors.append("SSE stream did not reach done.")
    if not nat.done:
        errors.append("NAT stream did not reach a completed response.")

    if sse.steps != nat.steps:
        errors.append(
            "Step order mismatch:\n"
            f"  SSE: {' -> '.join(sse.steps) if sse.steps else '-'}\n"
            f"  NAT: {' -> '.join(nat.steps) if nat.steps else '-'}"
        )

    if nat.transport == "nat_websocket" and not nat.final_text.strip():
        errors.append("NAT completed without a final assistant response body.")

    for label, summary in (("SSE", sse), ("NAT", nat)):
        persisted = summary.persisted
        if not persisted:
            warnings.append(f"{label}: no persisted session/result snapshot was available for comparison.")
            continue
        if persisted.status != "ready":
            errors.append(f"{label}: persisted session status is {persisted.status!r}, expected 'ready'.")
        if persisted.step != "ready":
            warnings.append(f"{label}: persisted session step is {persisted.step!r}, expected 'ready'.")
        if persisted.posts <= 0:
            warnings.append(f"{label}: persisted posts are empty.")
        if persisted.narratives <= 0:
            warnings.append(f"{label}: persisted narratives are empty.")
        if not persisted.has_brief:
            warnings.append(f"{label}: persisted brief is missing.")

    if sse.persisted and nat.persisted:
        pairs = [
            ("posts", sse.persisted.posts, nat.persisted.posts),
            ("analyses", sse.persisted.analyses, nat.persisted.analyses),
            ("narratives", sse.persisted.narratives, nat.persisted.narratives),
        ]
        for name, left, right in pairs:
            if left != right:
                message = f"Persisted {name} counts differ: SSE={left}, NAT={right}."
                if strict_db_counts:
                    errors.append(message)
                else:
                    warnings.append(message)

    return errors, warnings


async def _run(args: argparse.Namespace) -> int:
    sse_task = _collect_sse(args.topic, args.narrative_count, args.sse_url, args.timeout_sec)
    nat_task = _collect_nat(args.topic, args.nat_ws_url, args.timeout_sec)
    sse, nat = await asyncio.gather(sse_task, nat_task)

    sse.persisted = await _load_persisted(sse.session_id)
    nat.persisted = await _load_persisted(nat.session_id)

    print(_format_summary(sse))
    print()
    print(_format_summary(nat))
    print()

    errors, warnings = _compare_summaries(sse, nat, strict_db_counts=args.strict_db_counts)

    if warnings:
        print("Warnings:")
        for warning in warnings:
            print(f"  - {warning}")
        print()

    if errors:
        print("Parity check failed:")
        for error in errors:
            print(f"  - {error}")
        return 1

    print("Parity check passed.")
    return 0


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Compare SSE and NAT transport parity for Eye Data.")
    parser.add_argument("--topic", required=True, help="Topic to run through both transports.")
    parser.add_argument(
        "--narrative-count",
        type=int,
        default=5,
        help="Narrative count for the SSE /run request. Defaults to 5 to match the current NAT wrapper.",
    )
    parser.add_argument(
        "--sse-url",
        default="http://127.0.0.1:8000/run",
        help="SSE backend /run URL.",
    )
    parser.add_argument(
        "--nat-ws-url",
        default="ws://127.0.0.1:8001/websocket",
        help="NAT websocket URL.",
    )
    parser.add_argument(
        "--timeout-sec",
        type=float,
        default=300.0,
        help="Per-transport timeout in seconds.",
    )
    parser.add_argument(
        "--strict-db-counts",
        action="store_true",
        help="Fail if persisted post/analysis/narrative counts differ between SSE and NAT.",
    )
    return parser


def main() -> int:
    parser = _build_parser()
    args = parser.parse_args()
    try:
        return asyncio.run(_run(args))
    except KeyboardInterrupt:
        return 130
    except httpx.HTTPError as exc:
        print(f"HTTP error: {exc}", file=sys.stderr)
        return 1
    except OSError as exc:
        message = str(exc).strip() or f"{type(exc).__name__}"
        print(f"Network error: {message}", file=sys.stderr)
        return 1
    except TimeoutError:
        print("Timed out while waiting for one of the transports to finish.", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
