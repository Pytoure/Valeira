"""Persist node — write final results to database, update session status."""

import asyncio

from pipeline.db import session_repo, event_repo, results_repo
from pipeline.graph.state import PipelineState


async def persist_node(state: PipelineState) -> dict:
    session_id = state.get("session_id", "")
    posts = state.get("posts", [])
    analyses = state.get("analyses", [])
    narratives = state.get("narratives", [])
    brief = state.get("brief", {})
    events: list[dict] = []

    if not session_id:
        return {
            "step": "ready",
            "progress": 1.0,
            "events": [{"type": "warn", "payload": {"message": "No session_id — skipping persist"}}],
        }

    # Prepare data for parallel DB writes
    db_posts = [
        {
            "post_id": p["post_id"], "evidence_id": p.get("evidence_id"),
            "platform": p.get("platform", "other"), "author": p.get("author"),
            "url": p.get("url", ""), "title": p.get("title"), "excerpt": p.get("excerpt"),
            "timestamp": p.get("timestamp"),
            "relevance_score": p.get("relevance_score", 0), "recency_score": p.get("recency_score", 0),
            "engagement_score": p.get("engagement_score", 0), "text_richness_score": p.get("text_richness_score", 0),
            "rank_score": p.get("rank_score", 0),
            "raw": {"source": p.get("source", ""), "query_keyword": p.get("query_keyword")},
        }
        for p in posts
    ]
    db_analyses = [
        {
            "post_id": a["post_id"], "sentiment_label": a.get("sentiment_label", "neutral"),
            "sentiment_confidence": a.get("sentiment_confidence", 0), "key_takeaway": a.get("key_takeaway", ""),
            "risk_tags": a.get("risk_tags", []), "opportunity_tags": a.get("opportunity_tags", []),
            "narrative_candidates": a.get("narrative_candidates", []), "icon_key": a.get("icon_key", "noise"),
            "evidence_quality": a.get("evidence_quality", 0), "classifier_meta": a.get("classifier_meta", {}),
        }
        for a in analyses
    ]
    db_narratives = [
        {
            "narrative_id": n["narrative_id"], "title": n.get("title", ""),
            "summary": n.get("summary", ""), "sentiment_lean": n.get("sentiment_lean", "neutral"),
            "confidence": n.get("confidence", 0), "momentum": n.get("momentum", "steady"),
            "post_count": n.get("post_count", 0), "top_post_ids": n.get("top_post_ids", []),
            "icon_key": n.get("icon_key", "noise"),
        }
        for n in narratives
    ]

    # Run all four DB writes in parallel
    async def _safe(coro, label):
        try:
            await coro
        except Exception:
            events.append({"type": "warn", "payload": {"message": f"Failed to persist {label}"}})

    await asyncio.gather(
        _safe(results_repo.upsert_posts(session_id, db_posts), "posts"),
        _safe(results_repo.upsert_analyses(session_id, db_analyses), "analyses"),
        _safe(results_repo.replace_narratives(session_id, db_narratives), "narratives"),
        _safe(results_repo.upsert_brief(session_id, brief) if brief else asyncio.sleep(0), "brief"),
    )

    # Upsert the session row at the end so snapshot replay still works even if
    # the eager session bootstrap at run start failed.
    try:
        meta = {
            "provider": "ai",
            "narrative_count": state.get("narrative_count", 10),
            "artifacts": {
                "nodes": state.get("map_nodes", []),
                "edges": state.get("map_edges", []),
                "tape": state.get("tape", []),
                "clusters": state.get("clusters", []),
                "cards": state.get("cards", []),
                "narratives": narratives,
                "brief": brief,
                "coverage": state.get("coverage", {}),
            },
        }
        await session_repo.create_session(
            session_id=session_id,
            topic=str(state.get("topic", "") or ""),
            status="ready",
            step="ready",
            progress=1.0,
            meta=meta,
        )
    except Exception:
        events.append({"type": "warn", "payload": {"message": "Failed to update session status"}})

    # Flush accumulated events to DB
    try:
        all_events = state.get("events", []) + events
        if all_events:
            db_events = [
                {"session_id": session_id, "type": e.get("type", "unknown"), "payload": e.get("payload", {})}
                for e in all_events
            ]
            await event_repo.insert_events_batch(db_events)
    except Exception:
        pass  # best-effort

    events.append({"type": "persist.done", "payload": {
        "posts": len(posts),
        "analyses": len(analyses),
        "narratives": len(narratives),
        "has_brief": bool(brief),
    }})

    return {
        "step": "ready",
        "progress": 1.0,
        "events": events,
    }
