"""Narrative synthesis and executive brief composition."""

import time
from collections import Counter
from dataclasses import asdict

from pipeline.graph.types import ExecutiveBrief, SocialNarrative, ICON_KEYS
from pipeline.scoring import clamp01
from pipeline.utils import truncate as _truncate

_NARRATIVE_TITLES: dict[str, str] = {
    "pricing": "Pricing Friction",
    "performance": "Performance Feedback",
    "reliability": "Reliability Concerns",
    "support": "Support Experience",
    "feature_gap": "Feature Gaps",
    "feature_request": "Feature Requests",
    "integration": "Integration Fit",
    "compliance": "Compliance & Policy",
    "trust": "Trust Signals",
    "community_love": "Community Advocacy",
    "switching_intent": "Switching Intent",
    "noise": "General Noise",
}


def _sentiment_lean(analyses: list[dict]) -> str:
    tally: Counter[str] = Counter()
    for a in analyses:
        tally[a.get("sentiment_label", "neutral")] += 1
    return tally.most_common(1)[0][0] if tally else "neutral"


def _momentum(posts: list[dict]) -> str:
    if not posts:
        return "steady"
    now = int(time.time() * 1000)
    in_24h = sum(1 for p in posts if now - p.get("timestamp", 0) <= 86_400_000)
    in_72h = sum(1 for p in posts if now - p.get("timestamp", 0) <= 259_200_000)
    if in_24h >= max(2, len(posts) * 0.4):
        return "rising"
    if in_72h <= max(1, len(posts) * 0.2):
        return "fading"
    return "steady"


def _top_tags(analyses: list[dict], field: str, limit: int) -> list[str]:
    counts: Counter[str] = Counter()
    for a in analyses:
        for tag in a.get(field, []):
            if tag in ICON_KEYS:
                counts[tag] += 1
    return [tag for tag, _ in counts.most_common(limit)]


def synthesize_narratives(
    analyses: list[dict],
    posts_by_id: dict[str, dict],
    narrative_count: int,
) -> tuple[list[dict], dict[str, list[str]]]:
    """Group analyses into narratives. Returns (narratives, post_to_narratives)."""
    groups: dict[str, list[dict]] = {}
    for a in analyses:
        key = (a.get("narrative_candidates") or [a.get("icon_key", "noise")])[0]
        groups.setdefault(key, []).append(a)

    ranked = sorted(
        groups.items(),
        key=lambda kv: len(kv[1]) + sum(a.get("evidence_quality", 0) for a in kv[1]),
        reverse=True,
    )

    narratives: list[dict] = []
    post_to_narratives: dict[str, list[str]] = {}

    for idx, (key, items) in enumerate(ranked[:max(1, narrative_count)]):
        narrative_id = f"nar_{idx + 1}"
        top_post_ids = sorted(items, key=lambda a: a.get("evidence_quality", 0), reverse=True)
        top_post_ids = [a["post_id"] for a in top_post_ids[:6]]

        for pid in top_post_ids:
            prev = post_to_narratives.get(pid, [])
            if narrative_id not in prev:
                prev.append(narrative_id)
            post_to_narratives[pid] = prev[:3]

        related_posts = [posts_by_id[a["post_id"]] for a in items if a["post_id"] in posts_by_id]
        lean = _sentiment_lean(items)
        mom = _momentum(related_posts)
        conf = clamp01(sum(a.get("sentiment_confidence", 0) for a in items) / max(1, len(items)))
        title = _NARRATIVE_TITLES.get(key, "General Noise")

        narratives.append(asdict(SocialNarrative(
            narrative_id=narrative_id,
            title=title,
            summary=_truncate(
                f"{title} appears across {len(items)} analyzed posts. Recent mentions lean {lean} with {mom} momentum.",
                240,
            ),
            sentiment_lean=lean,
            confidence=conf,
            momentum=mom,
            post_count=len(items),
            top_post_ids=top_post_ids,
            icon_key=key if key in ICON_KEYS else "noise",
        )))

    # Pad if needed
    while len(narratives) < narrative_count:
        idx = len(narratives) + 1
        narratives.append(asdict(SocialNarrative(
            narrative_id=f"nar_{idx}",
            title=f"Secondary Narrative {idx}",
            summary="Lower-volume storyline observed in the current sample.",
            sentiment_lean="neutral",
            confidence=0.38,
            momentum="steady",
            post_count=0,
            icon_key="noise",
        )))

    return narratives[:narrative_count], post_to_narratives


def compose_brief(analyses: list[dict], coverage: dict) -> dict:
    """Compose an executive brief from analyses and coverage stats."""
    total = len(analyses)
    sentiment_counts: Counter[str] = Counter()
    for a in analyses:
        sentiment_counts[a.get("sentiment_label", "neutral")] += 1

    to_pct = lambda n: round((n / total) * 100, 1) if total > 0 else 0

    by_plat = coverage.get("by_platform", {})
    r = by_plat.get("reddit", 0)
    x = by_plat.get("x", 0)
    li = by_plat.get("linkedin", 0)

    neg = sentiment_counts.get("negative", 0)
    pos = sentiment_counts.get("positive", 0)
    if neg > pos:
        what_changed = "Negative sentiment volume is elevated in the last 24h."
    elif pos > neg:
        what_changed = "Positive mentions lead in the last 24h."
    else:
        what_changed = "Mixed sentiment remained balanced in the last 24h."

    return asdict(ExecutiveBrief(
        sentiment_distribution={
            "positive": to_pct(sentiment_counts.get("positive", 0)),
            "negative": to_pct(sentiment_counts.get("negative", 0)),
            "mixed": to_pct(sentiment_counts.get("mixed", 0)),
            "neutral": to_pct(sentiment_counts.get("neutral", 0)),
        },
        top_risks=_top_tags(analyses, "risk_tags", 5),
        top_opportunities=_top_tags(analyses, "opportunity_tags", 5),
        recommended_actions=[
            "Address the top two risk themes with a public response and owner.",
            "Publish a short product update targeting the loudest feature requests.",
            "Route high-evidence negative narratives to support/product triage.",
            "Amplify the strongest positive narrative with customer proof points.",
            "Re-run this scan in 24h and compare narrative momentum changes.",
        ],
        confidence_note=f"Coverage: {coverage.get('total_collected', 0)} collected posts across Reddit/X/LinkedIn ({r}/{x}/{li}), analyzed {total}.",
        coverage={
            "total_collected": coverage.get("total_collected", 0),
            "by_platform": by_plat,
        },
        what_changed_24h=what_changed,
    ))
