"""Plan node — generate search keywords from topic via LLM."""

import re

from pipeline.graph.state import PipelineState
from pipeline.config import settings
from pipeline.llm.client import chat_json, load_prompt
from pipeline.llm.schemas import PlanOutput
from pipeline.utils import clean_keyword as _clean_keyword

KEYWORD_COUNT = 6


def _fallback_keywords(topic: str) -> list[str]:
    """Generate basic keywords if LLM fails."""
    base = topic.strip()
    if not base:
        return ["product review"]
    words = re.sub(r"[^\w\s]", "", base).split()
    short = " ".join(words[:3])
    return [
        short,
        f"{short} review",
        f"{short} vs",
        f"{short} alternatives",
        f"{short} feedback",
        f"{short} pricing",
    ][:KEYWORD_COUNT]


async def plan_node(state: PipelineState) -> dict:
    topic = state["topic"]
    system_tpl, user_tpl = load_prompt("plan")
    user = user_tpl.format(query=topic, keyword_count=KEYWORD_COUNT)

    events: list[dict] = []

    try:
        result = await chat_json(
            system_tpl,
            user,
            PlanOutput,
            model=settings.llm_model_plan,
        )
        keywords = [_clean_keyword(k) for k in result.keywords if k.strip()][:KEYWORD_COUNT]
        angles = result.angles or []
    except Exception:
        keywords = _fallback_keywords(topic)
        angles = []
        events.append({"type": "warn", "payload": {"message": "Plan LLM failed, using fallback keywords"}})

    # Pad to KEYWORD_COUNT if LLM returned fewer
    if len(keywords) < KEYWORD_COUNT:
        fallbacks = _fallback_keywords(topic)
        seen = set(k.lower() for k in keywords)
        for fb in fallbacks:
            if fb.lower() not in seen and len(keywords) < KEYWORD_COUNT:
                keywords.append(fb)
                seen.add(fb.lower())

    events.append({
        "type": "plan",
        "payload": {"keywords": keywords, "angles": angles},
    })

    return {
        "step": "plan",
        "progress": 0.10,
        "keywords": keywords,
        "angles": angles,
        "events": events,
    }
