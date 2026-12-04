"""Synthesize node — narratives + executive brief, with optional AI refinement."""

import json

from pipeline.graph.state import PipelineState
from pipeline.llm.client import chat_json, load_prompt
from pipeline.llm.schemas import SynthesizeOutput
from pipeline.scoring import clamp01
from pipeline.synthesis import compose_brief, synthesize_narratives
from pipeline.utils import truncate as _truncate


async def _ai_refine(
    topic: str,
    narrative_count: int,
    analyses: list[dict],
    posts_by_id: dict[str, dict],
    coverage: dict,
) -> tuple[list[dict], dict] | None:
    """Use LLM to produce polished narratives + brief from post analyses."""
    if not analyses:
        return None

    system_tpl, user_tpl = load_prompt("synthesize")

    # Build summary items for the LLM
    summary_items = sorted(analyses, key=lambda a: a.get("evidence_quality", 0), reverse=True)[:180]
    summary_items = [
        {
            "postId": a["post_id"],
            "platform": posts_by_id.get(a["post_id"], {}).get("platform", "other"),
            "category": a.get("icon_key", "noise"),
            "sentiment": a.get("sentiment_label", "neutral"),
            "sentimentConfidence": a.get("sentiment_confidence", 0.5),
            "summary": _truncate(a.get("key_takeaway", ""), 190),
            "evidenceQuality": a.get("evidence_quality", 0),
        }
        for a in summary_items
    ]

    payload = json.dumps({
        "topic": topic,
        "narrativeCount": narrative_count,
        "coverage": coverage,
        "postSummaries": summary_items,
    })
    user = user_tpl.format(narrative_count=narrative_count, payload=payload)

    try:
        result = await chat_json(system_tpl, user, SynthesizeOutput)

        narratives = []
        for idx, item in enumerate(result.narratives[:narrative_count]):
            top_ids = [pid for pid in (item.postIds or []) if pid in posts_by_id][:6]
            narratives.append({
                "narrative_id": f"nar_{idx + 1}",
                "title": _truncate(item.title, 64),
                "summary": _truncate(item.summary, 300),
                "sentiment_lean": item.sentimentLean,
                "confidence": clamp01(item.confidence),
                "momentum": item.momentum,
                "post_count": max(0, len(top_ids)),
                "top_post_ids": top_ids,
                "icon_key": item.category,
            })

        brief = {
            "top_risks": list(result.brief.topRisks)[:5],
            "top_opportunities": list(result.brief.topOpportunities)[:5],
            "recommended_actions": list(result.brief.recommendedActions)[:5],
            "what_changed_24h": result.brief.whatChanged24h,
            "confidence_note": result.brief.confidenceNote,
        }
        return narratives, brief
    except Exception:
        return None


async def synthesize_node(state: PipelineState) -> dict:
    analyses = state.get("analyses", [])
    posts = state.get("posts", [])
    coverage = state.get("coverage", {})
    topic = state["topic"]
    narrative_count = state.get("narrative_count", 10)
    events: list[dict] = []

    if not analyses:
        return {
            "step": "synthesize_narratives",
            "progress": 0.88,
            "narratives": [],
            "brief": {},
            "events": [{"type": "warn", "payload": {"message": "No analyses to synthesize"}}],
        }

    posts_by_id = {p["post_id"]: p for p in posts}

    # Step 1: Heuristic synthesis
    narratives, _ = synthesize_narratives(analyses, posts_by_id, narrative_count)
    brief = compose_brief(analyses, coverage)

    events.append({"type": "synthesize.heuristic", "payload": {
        "narratives": len(narratives),
        "sentiment": brief.get("sentiment_distribution", {}),
    }})

    # Step 2: AI refinement
    ai_result = await _ai_refine(topic, narrative_count, analyses, posts_by_id, coverage)
    if ai_result:
        ai_narratives, ai_brief = ai_result
        # Use AI narratives if we got enough
        if ai_narratives:
            narratives = ai_narratives
        # Merge AI brief fields into heuristic brief
        for key in ("top_risks", "top_opportunities", "recommended_actions", "what_changed_24h", "confidence_note"):
            if ai_brief.get(key):
                brief[key] = ai_brief[key]

        events.append({"type": "synthesize.ai", "payload": {
            "narratives": len(narratives),
            "ai_refined": True,
        }})
    else:
        events.append({"type": "synthesize.ai", "payload": {"ai_refined": False}})

    events.append({"type": "synthesize.done", "payload": {
        "narratives": len(narratives),
        "top_risks": brief.get("top_risks", []),
        "top_opportunities": brief.get("top_opportunities", []),
    }})

    return {
        "step": "synthesize_narratives",
        "progress": 0.88,
        "narratives": narratives,
        "brief": brief,
        "events": events,
    }
