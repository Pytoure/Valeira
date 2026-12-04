"""NAT adapter — wraps PipelineState graph for langgraph_wrapper's messages interface.

NAT's langgraph_wrapper expects:
  Input:  {"messages": [HumanMessage("topic text")]}
  Output: {"messages": [AIMessage("results summary")]}

This module provides a compiled graph (`agent`) that bridges that interface
to our PipelineState-based pipeline.
"""

import asyncio
import time
import uuid
from typing import Annotated, TypedDict

from langchain_core.messages import AIMessage, BaseMessage
from langgraph.graph import StateGraph, START, END
from langgraph.graph.message import add_messages

from pipeline.graph.pipeline import build_pipeline
from pipeline.db import session_repo

try:
    from nat.builder.context import Context
    from nat.data_models.intermediate_step import (
        IntermediateStepPayload,
        IntermediateStepType,
        StreamEventData,
    )
except Exception:  # pragma: no cover - NAT is only present in nat serve runtime
    Context = None
    IntermediateStepPayload = None
    IntermediateStepType = None
    StreamEventData = None


class NATState(TypedDict):
    messages: Annotated[list[BaseMessage], add_messages]


_pipeline = build_pipeline()
_PIPELINE_STAGES = (
    "plan",
    "search",
    "collect",
    "rank",
    "analyze",
    "synthesize",
    "render",
    "persist",
)
_STEP_TO_STAGE = {
    "plan": "plan",
    "search": "search",
    "collect": "collect",
    "rank": "rank",
    "analyze_posts": "analyze",
    "synthesize_narratives": "synthesize",
    "render": "render",
    "persist": "persist",
    "ready": "persist",
}


def _coerce_message_content_to_text(content) -> str:
    """Extract plain text from LangChain/NAT message content shapes."""
    if isinstance(content, str):
        return content.strip()

    if isinstance(content, list):
        parts: list[str] = []
        for item in content:
            if isinstance(item, str):
                text = item.strip()
                if text:
                    parts.append(text)
                continue

            if isinstance(item, dict):
                text = item.get("text")
                if isinstance(text, str) and text.strip():
                    parts.append(text.strip())
                continue

            text = getattr(item, "text", None)
            if isinstance(text, str) and text.strip():
                parts.append(text.strip())

        return "\n".join(parts).strip()

    return str(content).strip()


def _build_summary(result: dict, topic: str) -> str:
    """Build a human-readable report from the final pipeline state."""
    narratives = result.get("narratives", [])
    brief = result.get("brief", {})

    summary_parts = [f"## Social Intelligence Report: {topic}\n"]

    sentiment = brief.get("sentiment_distribution", {})
    if sentiment:
        summary_parts.append("### Sentiment Distribution")
        for label, pct in sentiment.items():
            summary_parts.append(f"- {label}: {pct}%")
        summary_parts.append("")

    if narratives:
        summary_parts.append(f"### Top {len(narratives)} Narratives")
        for n in narratives:
            momentum = n.get("momentum", "steady")
            lean = n.get("sentiment_lean", "neutral")
            summary_parts.append(f"- **{n['title']}** ({lean}, {momentum}) — {n.get('summary', '')}")
        summary_parts.append("")

    risks = brief.get("top_risks", [])
    opps = brief.get("top_opportunities", [])
    if risks:
        summary_parts.append("### Top Risks")
        for r in risks:
            summary_parts.append(f"- {r}")
        summary_parts.append("")
    if opps:
        summary_parts.append("### Top Opportunities")
        for o in opps:
            summary_parts.append(f"- {o}")
        summary_parts.append("")

    coverage = brief.get("coverage", {})
    if coverage:
        summary_parts.append(
            f"*Coverage: {coverage.get('total_collected', 0)} posts collected and analyzed.*"
        )

    return "\n".join(summary_parts)


class _NatProgressEmitter:
    """Push custom NAT intermediate steps for pipeline stage progress."""

    def __init__(self, topic: str, session_id: str):
        self.topic = topic
        self.session_id = session_id
        self._workflow_uuid = f"workflow-{uuid.uuid4()}"
        self._step_uuids = {step: f"{step}-{uuid.uuid4()}" for step in _PIPELINE_STAGES}
        self._manager = self._get_manager()

    def _get_manager(self):
        if Context is None:
            return None
        try:
            return Context.get().intermediate_step_manager
        except Exception:
            return None

    def _push(self, event_type, *, name: str, event_uuid: str, payload: dict):
        if not self._manager or IntermediateStepPayload is None or StreamEventData is None:
            return
        try:
            self._manager.push_intermediate_step(
                IntermediateStepPayload(
                    event_type=event_type,
                    event_timestamp=time.time(),
                    name=name,
                    UUID=event_uuid,
                    data=StreamEventData(payload=payload),
                )
            )
        except Exception:
            # NAT progress is best-effort; the wrapped pipeline should still complete.
            return

    def workflow_start(self):
        self._push(
            IntermediateStepType.CUSTOM_START,
            name="workflow",
            event_uuid=self._workflow_uuid,
            payload={
                "kind": "workflow",
                "topic": self.topic,
                "session_id": self.session_id,
                "status": "started",
            },
        )

    def workflow_end(self, result: dict):
        self._push(
            IntermediateStepType.CUSTOM_END,
            name="workflow",
            event_uuid=self._workflow_uuid,
            payload={
                "kind": "workflow",
                "topic": self.topic,
                "session_id": self.session_id,
                "status": "completed",
                "progress": result.get("progress", 1.0),
                "step": result.get("step", "ready"),
            },
        )

    def stage_start(self, stage: str, progress: float | None = None):
        self._push(
            IntermediateStepType.CUSTOM_START,
            name=stage,
            event_uuid=self._step_uuids[stage],
            payload={
                "kind": "stage",
                "step": stage,
                "status": "started",
                "progress": progress,
            },
        )

    def stage_end(self, stage: str, chunk: dict):
        self._push(
            IntermediateStepType.CUSTOM_END,
            name=stage,
            event_uuid=self._step_uuids[stage],
            payload={
                "kind": "stage",
                "step": stage,
                "status": "completed",
                "progress": chunk.get("progress"),
                "reported_step": chunk.get("step", stage),
            },
        )


def _normalize_stage(step: str | None) -> str | None:
    """Normalize internal PipelineState.step values to UI-facing pipeline stages."""
    if not step:
        return None
    return _STEP_TO_STAGE.get(step)


async def _bootstrap_session_row(session_id: str, topic: str) -> None:
    """Best-effort eager session create so the UI can replay the run mid-flight."""
    retry_delays = (0.2, 0.6, 1.2)
    for attempt in range(len(retry_delays) + 1):
        try:
            await session_repo.create_session(
                session_id=session_id,
                topic=topic,
                status="running",
                step="plan",
                progress=0.0,
                meta={"provider": "ai"},
            )
            return
        except Exception:
            if attempt >= len(retry_delays):
                return
            await asyncio.sleep(retry_delays[attempt])


async def _run_pipeline(state: NATState) -> dict:
    """Extract topic from messages, run pipeline, return results as a message."""
    messages = state.get("messages", [])

    # Extract topic from the last human message
    topic = "Bright Data"
    for msg in reversed(messages):
        raw_content = msg.content if hasattr(msg, "content") else str(msg)
        content = _coerce_message_content_to_text(raw_content)
        if content:
            topic = content
            break

    session_id = str(uuid.uuid4())
    emitter = _NatProgressEmitter(topic, session_id)
    await _bootstrap_session_row(session_id, topic)
    emitter.workflow_start()
    emitter.stage_start(_PIPELINE_STAGES[0], progress=0.0)

    result: dict = {
        "narratives": [],
        "brief": {},
        "progress": 0.0,
        "step": "plan",
    }
    active_stage = _PIPELINE_STAGES[0]
    last_completed_idx = -1

    try:
        async for chunk in _pipeline.astream(
            {
                "session_id": session_id,
                "topic": topic,
                "narrative_count": 5,
                "events": [],
                "perf_marks": [],
            },
            stream_mode="values",
        ):
            result = chunk
            completed_stage = _normalize_stage(chunk.get("step"))
            if completed_stage is None:
                continue

            completed_idx = _PIPELINE_STAGES.index(completed_stage)
            for idx in range(last_completed_idx + 1, completed_idx + 1):
                stage_name = _PIPELINE_STAGES[idx]
                if active_stage != stage_name:
                    emitter.stage_start(stage_name, progress=chunk.get("progress"))
                    active_stage = stage_name
                emitter.stage_end(stage_name, chunk)
                last_completed_idx = idx

            next_index = last_completed_idx + 1
            if next_index < len(_PIPELINE_STAGES):
                next_stage = _PIPELINE_STAGES[next_index]
                if active_stage != next_stage:
                    emitter.stage_start(next_stage, progress=chunk.get("progress"))
                    active_stage = next_stage
    finally:
        emitter.workflow_end(result)

    summary = _build_summary(result, topic)

    return {"messages": [AIMessage(content=summary)]}


# Build the NAT-compatible graph
_graph = StateGraph(NATState)
_graph.add_node("pipeline", _run_pipeline)
_graph.add_edge(START, "pipeline")
_graph.add_edge("pipeline", END)

# This is what nat_config.yaml points to via `graph: pipeline/graph/nat_adapter.py:agent`
agent = _graph.compile()
