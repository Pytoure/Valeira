"""Rank node — score posts, select top N."""

import time
from dataclasses import asdict

from pipeline.graph.state import PipelineState
from pipeline.graph.types import CoverageStats
from pipeline.scoring import (
    engagement_score,
    rank_score,
    recency_score,
    relevance_score,
    richness_score,
)

TARGET_POSTS = 90
PER_PLATFORM_CAP = 30


async def rank_node(state: PipelineState) -> dict:
    posts = state.get("posts", [])
    topic = state["topic"]
    now_ms = int(time.time() * 1000)
    events: list[dict] = []

    if not posts:
        empty_coverage = asdict(CoverageStats())
        return {
            "step": "rank",
            "progress": 0.50,
            "posts": [],
            "coverage": empty_coverage,
            "events": [{"type": "warn", "payload": {"message": "No posts to rank"}}],
        }

    # Score each post
    for p in posts:
        text = f"{p.get('title', '')} {p.get('excerpt', '')}"
        rel = relevance_score(topic, text)
        rec = recency_score(p.get("timestamp") or now_ms, now_ms)
        eng = engagement_score(p.get("url", ""), text)
        rich = richness_score(p.get("excerpt") or p.get("title") or "")
        p["relevance_score"] = rel
        p["recency_score"] = rec
        p["engagement_score"] = eng
        p["text_richness_score"] = rich
        p["rank_score"] = rank_score(rel, rec, eng, rich)

    # Group by platform, sort each group by rank
    by_platform: dict[str, list[dict]] = {"reddit": [], "x": [], "linkedin": [], "other": []}
    for p in sorted(posts, key=lambda x: x["rank_score"], reverse=True):
        plat = p.get("platform", "other")
        by_platform.setdefault(plat, []).append(p)

    # Round-robin selection across social platforms
    selected: list[dict] = []
    selected_urls: set[str] = set()
    cursor = 0
    social_target = TARGET_POSTS

    while len(selected) < social_target:
        added = False
        for plat in ("reddit", "x", "linkedin"):
            bucket = by_platform.get(plat, [])
            if cursor < len(bucket) and len(selected) < social_target:
                post = bucket[cursor]
                if post["url"] not in selected_urls:
                    selected.append(post)
                    selected_urls.add(post["url"])
                    added = True
        if not added:
            break
        cursor += 1

    # Fill remainder with 'other' and any leftover social
    if len(selected) < TARGET_POSTS:
        for plat in ("other", "reddit", "x", "linkedin"):
            for p in by_platform.get(plat, []):
                if p["url"] in selected_urls:
                    continue
                selected.append(p)
                selected_urls.add(p["url"])
                if len(selected) >= TARGET_POSTS:
                    break

    # Re-sort by rank
    ranked = sorted(selected, key=lambda x: x["rank_score"], reverse=True)

    # Coverage stats
    platform_counts: dict[str, int] = {}
    for p in selected:
        plat = p["platform"]
        platform_counts[plat] = platform_counts.get(plat, 0) + 1

    coverage = asdict(CoverageStats(
        total_collected=len(selected),
        by_platform=platform_counts,
    ))

    events.append({"type": "rank.done", "payload": {
        "total": len(selected),
        "by_platform": platform_counts,
        "top_score": round(ranked[0]["rank_score"], 3) if ranked else 0,
        "bottom_score": round(ranked[-1]["rank_score"], 3) if ranked else 0,
    }})

    return {
        "step": "rank",
        "progress": 0.50,
        "posts": selected,
        "coverage": coverage,
        "events": events,
    }
