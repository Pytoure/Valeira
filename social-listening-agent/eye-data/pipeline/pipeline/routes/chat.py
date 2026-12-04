"""POST /chat — answer follow-up questions over persisted session artifacts."""

from __future__ import annotations

import json
from typing import Any

from fastapi import APIRouter
from fastapi.responses import JSONResponse
from pydantic import AliasChoices, BaseModel, ConfigDict, Field

from pipeline.config import settings
from pipeline.db import event_repo, results_repo, session_repo
from pipeline.llm.client import chat_text, load_prompt

router = APIRouter()


class ChatRequest(BaseModel):
    model_config = ConfigDict(extra="ignore", populate_by_name=True)

    session_id: str = Field(validation_alias=AliasChoices("session_id", "sessionId"))
    message: str = Field(min_length=2, max_length=2000)
    focus_evidence_ids: list[str] = Field(
        default_factory=list,
        validation_alias=AliasChoices("focus_evidence_ids", "focusEvidenceIds"),
        max_length=24,
    )


def _as_dict(value: Any) -> dict[str, Any]:
    return value if isinstance(value, dict) else {}


def _as_list(value: Any) -> list[Any]:
    return value if isinstance(value, list) else []


def _as_str(value: Any) -> str:
    return value if isinstance(value, str) else ""


def _as_float(value: Any) -> float:
    try:
        out = float(value)
    except (TypeError, ValueError):
        return 0.0
    return out if out == out else 0.0


def _truncate(raw: Any, limit: int) -> str:
    text = _as_str(raw).strip()
    if len(text) <= limit:
        return text
    if limit <= 3:
        return text[:limit]
    return f"{text[: limit - 3].rstrip()}..."


def _json(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False)


def _build_evidence(results: dict[str, Any]) -> list[dict[str, Any]]:
    posts = _as_list(results.get("posts"))
    analyses = _as_list(results.get("analyses"))
    analyses_by_post_id = {
        _as_str(item.get("post_id")): item
        for item in analyses
        if isinstance(item, dict) and _as_str(item.get("post_id"))
    }

    evidence: list[dict[str, Any]] = []
    for idx, raw_post in enumerate(posts):
        if not isinstance(raw_post, dict):
            continue

        post = raw_post
        analysis = _as_dict(analyses_by_post_id.get(_as_str(post.get("post_id"))))
        post_meta = _as_dict(post.get("raw"))
        evidence_id = _as_str(post.get("evidence_id")) or f"ev_{idx + 1}"
        url = _as_str(post.get("url"))
        if not evidence_id or not url:
            continue

        bullets = [_truncate(analysis.get("key_takeaway"), 190)] if _as_str(analysis.get("key_takeaway")).strip() else []
        catalysts = [
            _as_str(tag).strip()
            for tag in [*_as_list(analysis.get("risk_tags")), *_as_list(analysis.get("opportunity_tags"))]
            if _as_str(tag).strip()
        ][:8]

        evidence.append(
            {
                "id": evidence_id,
                "title": _truncate(post.get("title") or post.get("excerpt") or url, 220) or url,
                "source": _as_str(post.get("platform")) or "other",
                "url": url,
                "excerpt": _truncate(post.get("excerpt"), 520) or None,
                "queryKeyword": _truncate(post_meta.get("query_keyword"), 120) or None,
                "aiSummary": {
                    "bullets": bullets,
                    "catalysts": catalysts,
                    "sentiment": _as_str(analysis.get("sentiment_label")) or None,
                    "confidence": _as_float(analysis.get("sentiment_confidence")),
                },
            }
        )

    return evidence


def _build_prompt(
    *,
    session_topic: str,
    user_question: str,
    focus_evidence_ids: list[str],
    results: dict[str, Any],
    artifacts: dict[str, Any],
) -> tuple[str, str]:
    system_tpl, user_tpl = load_prompt("chat")

    evidence = _build_evidence(results)
    evidence_by_id = {item["id"]: item for item in evidence if item.get("id")}
    focus_evidence = [evidence_by_id[eid] for eid in focus_evidence_ids if eid in evidence_by_id][:12]

    focus_section = (
        f"Focus evidence (JSON):\n{_json(focus_evidence)}"
        if focus_evidence
        else "Focus evidence (JSON): []"
    )

    user = user_tpl.format(
        session_topic=session_topic,
        user_question=user_question,
        focus_evidence_section=focus_section,
        evidence=_json(evidence[:18]),
        tape=_json(_as_list(artifacts.get("tape"))[:12]),
        clusters=_json(_as_list(artifacts.get("clusters"))[:6]),
        map=_json(
            {
                "nodes": _as_list(artifacts.get("nodes"))[:26],
                "edges": _as_list(artifacts.get("edges"))[:40],
            }
        ),
    )
    return system_tpl, user


@router.post("/chat")
async def chat(req: ChatRequest):
    if not settings.llm_api_key:
        return JSONResponse(
            {"error": "Python chat backend is not configured (missing LLM_API_KEY)."},
            status_code=503,
        )

    session = await session_repo.get_session(req.session_id)
    if not session:
        return JSONResponse({"error": "Session not found"}, status_code=404)

    results = await results_repo.get_results(req.session_id) or {}
    artifacts = _as_dict(_as_dict(session.get("meta")).get("artifacts"))

    system, user = _build_prompt(
        session_topic=_as_str(session.get("topic")),
        user_question=req.message,
        focus_evidence_ids=[item for item in req.focus_evidence_ids if isinstance(item, str)][:24],
        results=results,
        artifacts=artifacts,
    )

    try:
        content = (await chat_text(system, user, temperature=0.2, max_tokens=650)).strip()
    except Exception as exc:
        message = _truncate(str(exc), 260)
        try:
            await event_repo.insert_event(
                req.session_id,
                "warn",
                {"message": f"Chat model call failed ({settings.llm_model}): {message}"},
            )
        except Exception:
            pass
        return JSONResponse(
            {"error": f"Chat model request failed ({settings.llm_model}). {message}"},
            status_code=502,
        )

    try:
        await event_repo.insert_events_batch(
            [
                {
                    "session_id": req.session_id,
                    "type": "chat.question",
                    "payload": {
                        "content": _truncate(req.message, 900),
                        "focusEvidenceIds": [item for item in req.focus_evidence_ids if isinstance(item, str)][:24],
                    },
                },
                {
                    "session_id": req.session_id,
                    "type": "chat.answer",
                    "payload": {"content": _truncate(content, 1800)},
                },
            ]
        )
    except Exception:
        pass

    return {
        "ok": bool(content),
        "content": content,
        "usage": {
            "provider": "ai",
            "model": settings.llm_model,
            "prompt_tokens": 0,
            "completion_tokens": 0,
            "total_tokens": 0,
        },
    }
