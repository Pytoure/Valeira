"""Heuristic post analysis — tag detection, takeaway extraction, card building."""

import re
from dataclasses import asdict

from pipeline.graph.types import CollectedPost, PostAnalysis, SocialCard, ICON_KEYS
from pipeline.scoring import clamp01
from pipeline.utils import truncate as _truncate

_TAG_PATTERNS: list[tuple[str, str, re.Pattern]] = [
    ("risk", "pricing", re.compile(r"price|pricing|expensive|cost|cheap", re.I)),
    ("opp", "performance", re.compile(r"slow|latency|fast|speed|performance|throughput", re.I)),
    ("risk", "reliability", re.compile(r"outage|down|reliable|reliability|unstable|uptime", re.I)),
    ("risk", "support", re.compile(r"support|ticket|customer service|response", re.I)),
    ("risk", "feature_gap", re.compile(r"missing|lack|gap|not available|cannot", re.I)),
    ("opp", "feature_request", re.compile(r"would love|wish|feature request|please add|roadmap", re.I)),
    ("opp", "integration", re.compile(r"integrat|sdk|api|workflow|pipeline|connector", re.I)),
    ("risk", "compliance", re.compile(r"compliance|gdpr|policy|legal|privacy|security", re.I)),
    ("risk", "trust", re.compile(r"trust|legit|credible|transparent|scam", re.I)),
    ("opp", "community_love", re.compile(r"love|recommend|fan|great job|amazing|kudos", re.I)),
    ("risk", "switching_intent", re.compile(r"switch|migrate|alternative|competitor|moving to", re.I)),
]


def detect_tags(text: str) -> tuple[list[str], list[str], str, list[str]]:
    """Detect risk/opportunity tags from text.

    Returns: (risk_tags, opportunity_tags, icon_key, narrative_candidates)
    """
    risks: list[str] = []
    opps: list[str] = []
    for kind, tag, pattern in _TAG_PATTERNS:
        if pattern.search(text):
            if kind == "risk":
                risks.append(tag)
            else:
                opps.append(tag)

    if not risks and not opps:
        opps.append("noise")

    risks = risks[:3]
    opps = opps[:3]
    icon_key = risks[0] if risks else opps[0] if opps else "noise"
    candidates = list(dict.fromkeys(risks + opps))[:3]
    return risks, opps, icon_key, candidates


def analyze_post(post: dict) -> dict:
    """Heuristic analysis of a single post. Returns PostAnalysis as dict."""
    text = f"{post.get('title', '')} {post.get('excerpt', '')}"
    risks, opps, icon_key, candidates = detect_tags(text)

    # Extract takeaway — first meaningful sentence or title
    takeaway = _truncate(post.get("title") or post.get("excerpt", ""), 180)
    excerpt = post.get("excerpt", "")
    if excerpt:
        sentences = re.split(r"[.!?]", excerpt)
        first = next((s.strip() for s in sentences if len(s.strip()) > 25), None)
        if first:
            takeaway = _truncate(first, 180)

    evidence_quality = clamp01(
        post.get("rank_score", 0) * 0.55
        + post.get("text_richness_score", 0) * 0.2
        + post.get("relevance_score", 0) * 0.25
    )

    return asdict(PostAnalysis(
        post_id=post["post_id"],
        sentiment_label="neutral",
        sentiment_confidence=0.5,
        key_takeaway=takeaway,
        risk_tags=risks,
        opportunity_tags=opps,
        narrative_candidates=candidates,
        icon_key=icon_key,
        evidence_quality=evidence_quality,
    ))


def card_from_post(post: dict, analysis: dict) -> dict:
    """Build a SocialCard dict from post + analysis."""
    return asdict(SocialCard(
        post_id=post["post_id"],
        evidence_id=post.get("evidence_id", ""),
        card_type="rich",
        platform=post.get("platform", "other"),
        author=post.get("author"),
        timestamp=post.get("timestamp", 0),
        url=post.get("url", ""),
        excerpt=_truncate(post.get("excerpt") or post.get("title", ""), 260),
        query_keyword=post.get("query_keyword"),
        query_keywords=post.get("query_keywords", []),
        sentiment_label=analysis.get("sentiment_label", "neutral"),
        sentiment_confidence=analysis.get("sentiment_confidence", 0.5),
        key_takeaway=_truncate(analysis.get("key_takeaway", ""), 190),
        risk_tags=analysis.get("risk_tags", []),
        opportunity_tags=analysis.get("opportunity_tags", []),
        icon_key=analysis.get("icon_key", "noise"),
        evidence_quality=analysis.get("evidence_quality", 0),
    ))
