"""Analyze node — heuristic + AI classification of posts."""

import asyncio
import json

from pipeline.analysis import analyze_post, card_from_post
from pipeline.graph.state import PipelineState
from pipeline.graph.types import ICON_KEYS
from pipeline.llm.client import chat_json, load_prompt
from pipeline.llm.schemas import CategorizeBatchOutput
from pipeline.scoring import clamp01
from pipeline.utils import truncate as _truncate

BATCH_SIZE = 16
MAX_CONCURRENCY = 25


async def _categorize_batch(
    topic: str,
    batch: list[tuple[dict, dict]],
    system_tpl: str,
    user_tpl: str,
) -> dict[str, dict]:
    """Call LLM to classify a batch of posts. Returns {postId: ai_result}."""
    input_items = [
        {
            "postId": post["post_id"],
            "platform": post.get("platform", "other"),
            "title": _truncate(post.get("title", ""), 120),
            "excerpt": _truncate(post.get("excerpt", ""), 300),
            "baselineSentiment": analysis.get("sentiment_label", "neutral"),
            "baselineTakeaway": _truncate(analysis.get("key_takeaway", ""), 160),
        }
        for post, analysis in batch
    ]

    payload = json.dumps({"topic": topic, "categories": list(ICON_KEYS), "posts": input_items})
    user = user_tpl.format(category_keys=", ".join(ICON_KEYS), payload=payload)

    try:
        result = await chat_json(system_tpl, user, CategorizeBatchOutput, temperature=0.1)
        return {item.postId: item.model_dump() for item in result.items}
    except Exception:
        return {}


def _apply_ai_result(analysis: dict, ai: dict) -> dict:
    """Merge AI classification into heuristic analysis."""
    sentiment = ai.get("sentiment", analysis["sentiment_label"])
    confidence_raw = ai.get("sentimentConfidence")
    confidence = clamp01(float(confidence_raw)) if confidence_raw is not None else 0.55

    icon_key = ai.get("category", analysis["icon_key"])
    if icon_key not in ICON_KEYS:
        icon_key = analysis["icon_key"]

    tags = [t for t in (ai.get("tags") or []) if t in ICON_KEYS][:3]

    risk_tags = ([icon_key] + tags)[:3] if sentiment in ("negative", "mixed") else analysis["risk_tags"]
    opp_tags = ([icon_key] + tags)[:3] if sentiment == "positive" else analysis["opportunity_tags"]

    importance = clamp01(float(ai.get("importance") or 0.55))
    urgency = clamp01(float(ai.get("urgency") or 0.45))
    evidence_quality = clamp01(
        analysis["evidence_quality"] * 0.5 + importance * 0.35 + urgency * 0.15
    )

    relevance_label = ai.get("relevance", "yes")

    return {
        **analysis,
        "sentiment_label": sentiment,
        "sentiment_confidence": confidence,
        "key_takeaway": _truncate(ai.get("summary") or analysis["key_takeaway"], 190),
        "risk_tags": risk_tags,
        "opportunity_tags": opp_tags,
        "narrative_candidates": list(dict.fromkeys([icon_key] + tags))[:3],
        "icon_key": icon_key,
        "evidence_quality": evidence_quality,
        "classifier_meta": {"relevance_label": relevance_label, "ai": True},
    }


async def analyze_node(state: PipelineState) -> dict:
    all_posts = state.get("posts", [])
    topic = state["topic"]
    events: list[dict] = []

    if not all_posts:
        return {
            "step": "analyze_posts",
            "progress": 0.72,
            "analyses": [],
            "cards": [],
            "events": [{"type": "warn", "payload": {"message": "No posts to analyze"}}],
        }

    # Step 1: Heuristic analysis for all deep posts
    analyses_by_id: dict[str, dict] = {}
    for post in all_posts:
        analysis = analyze_post(post)
        analyses_by_id[post["post_id"]] = analysis

    events.append({"type": "analyze.heuristic", "payload": {"count": len(analyses_by_id)}})

    # Step 2: AI batch classification
    system_tpl, user_tpl = load_prompt("categorize")
    batches: list[list[tuple[dict, dict]]] = []
    current_batch: list[tuple[dict, dict]] = []

    for post in all_posts:
        analysis = analyses_by_id[post["post_id"]]
        current_batch.append((post, analysis))
        if len(current_batch) >= BATCH_SIZE:
            batches.append(current_batch)
            current_batch = []
    if current_batch:
        batches.append(current_batch)

    sem = asyncio.Semaphore(MAX_CONCURRENCY)
    ai_updates: dict[str, dict] = {}

    async def _run_batch(batch: list[tuple[dict, dict]], idx: int):
        async with sem:
            result = await _categorize_batch(topic, batch, system_tpl, user_tpl)
            ai_updates.update(result)
            events.append({"type": "ai.categorize.progress", "payload": {
                "batch": idx + 1,
                "total_batches": len(batches),
                "updated": len(result),
            }})

    await asyncio.gather(*[_run_batch(b, i) for i, b in enumerate(batches)])

    # Step 3: Merge AI results into heuristic analyses
    for post_id, ai_result in ai_updates.items():
        if post_id in analyses_by_id:
            analyses_by_id[post_id] = _apply_ai_result(analyses_by_id[post_id], ai_result)

    # Step 4: Filter irrelevant posts
    relevant_ids: set[str] = set()
    for post_id, analysis in analyses_by_id.items():
        meta = analysis.get("classifier_meta", {})
        if meta.get("relevance_label", "yes") != "no":
            relevant_ids.add(post_id)

    filtered_count = len(analyses_by_id) - len(relevant_ids)

    # Step 5: Build cards
    analyses_list = [a for a in analyses_by_id.values() if a["post_id"] in relevant_ids]
    posts_by_id = {p["post_id"]: p for p in all_posts}
    cards = []
    for analysis in analyses_list:
        post = posts_by_id.get(analysis["post_id"])
        if post:
            cards.append(card_from_post(post, analysis))

    events.append({"type": "analyze.done", "payload": {
        "total": len(analyses_by_id),
        "ai_updated": len(ai_updates),
        "relevant": len(relevant_ids),
        "filtered": filtered_count,
        "cards": len(cards),
    }})

    return {
        "step": "analyze_posts",
        "progress": 0.72,
        "analyses": analyses_list,
        "cards": cards,
        "events": events,
    }
