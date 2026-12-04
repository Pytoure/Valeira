"""POST /run — start pipeline, stream SSE events."""

import json
import time
import uuid

from fastapi import APIRouter
from pydantic import AliasChoices, BaseModel, ConfigDict, Field
from sse_starlette.sse import EventSourceResponse

from pipeline.db import session_repo
from pipeline.graph.pipeline import build_pipeline
from pipeline.guardrails.rails import check_input

router = APIRouter()

# Compile graph once at module level
_graph = build_pipeline()


class RunRequest(BaseModel):
    model_config = ConfigDict(extra="ignore", populate_by_name=True)

    topic: str = Field(..., min_length=2, max_length=500)
    narrative_count: int = Field(
        default=10,
        ge=3,
        le=20,
        validation_alias=AliasChoices("narrative_count", "narrativeCount"),
    )


@router.post("/run")
async def run(req: RunRequest):
    # Input guardrails — block unsafe topics before pipeline starts
    allowed, reason = await check_input(req.topic)
    if not allowed:

        async def blocked_stream():
            yield {
                "event": "blocked",
                "data": json.dumps({"topic": req.topic, "reason": reason}),
            }

        return EventSourceResponse(blocked_stream())

    session_id = str(uuid.uuid4())
    started_at = int(time.time() * 1000)

    async def event_stream():
        # Create session in DB
        try:
            await session_repo.create_session(
                session_id=session_id,
                topic=req.topic,
                status="running",
                step="plan",
                progress=0.05,
                meta={
                    "provider": "ai",
                    "narrative_count": req.narrative_count,
                },
            )
        except Exception:
            pass  # still stream even if DB fails

        # Emit session ID immediately
        yield {
            "event": "session",
            "data": json.dumps(
                {
                    "sessionId": session_id,
                    "session_id": session_id,
                    "topic": req.topic,
                    "provider": "ai",
                    "startedAt": started_at,
                }
            ),
        }

        try:
            # Stream node-by-node using astream
            last_event_idx = 0
            async for chunk in _graph.astream(
                {
                    "session_id": session_id,
                    "topic": req.topic,
                    "narrative_count": req.narrative_count,
                    "events": [],
                    "perf_marks": [],
                },
                stream_mode="values",
            ):
                # Drain new events accumulated by nodes
                events = chunk.get("events", [])
                new_events = events[last_event_idx:]
                last_event_idx = len(events)

                for ev in new_events:
                    yield {
                        "event": ev.get("type", "step"),
                        "data": json.dumps(ev.get("payload", ev)),
                    }

                # Also emit progress updates
                step = chunk.get("step")
                progress = chunk.get("progress")
                if step:
                    yield {
                        "event": "step",
                        "data": json.dumps(
                            {
                                "sessionId": session_id,
                                "session_id": session_id,
                                "step": step,
                                "progress": progress,
                            }
                        ),
                    }

            # Final done event
            yield {
                "event": "done",
                "data": json.dumps(
                    {
                        "sessionId": session_id,
                        "session_id": session_id,
                        "status": "ready",
                    }
                ),
            }

        except Exception as e:
            # Update session status on error
            try:
                await session_repo.update_status(session_id, "error")
            except Exception:
                pass
            yield {
                "event": "error",
                "data": json.dumps(
                    {
                        "sessionId": session_id,
                        "session_id": session_id,
                        "message": str(e)[:500],
                    }
                ),
            }

    return EventSourceResponse(event_stream())
