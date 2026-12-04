"""Post scoring functions — relevance, recency, engagement, richness."""

import re
import time


def _tokenize(text: str) -> set[str]:
    return set(re.findall(r"[a-z0-9]+", text.lower()))


def clamp01(v: float) -> float:
    return max(0.0, min(1.0, v))


def relevance_score(topic: str, text: str) -> float:
    """Keyword overlap between topic and post text."""
    topic_tokens = _tokenize(topic)
    text_tokens = _tokenize(text)
    if not topic_tokens:
        return 0.5
    overlap = topic_tokens & text_tokens
    return clamp01(len(overlap) / len(topic_tokens))


def recency_score(ts_ms: int, now_ms: int | None = None) -> float:
    """Score based on age — newer is better."""
    now = now_ms or int(time.time() * 1000)
    age_days = max(0, (now - ts_ms) / 86_400_000)
    if age_days <= 1:
        return 1.0
    if age_days <= 3:
        return 0.86
    if age_days <= 7:
        return 0.72
    if age_days <= 14:
        return 0.56
    if age_days <= 30:
        return 0.38
    return 0.2


def richness_score(text: str) -> float:
    """Score based on text length."""
    length = len((text or "").strip())
    if length >= 420:
        return 1.0
    if length >= 260:
        return 0.82
    if length >= 160:
        return 0.62
    if length >= 80:
        return 0.44
    return 0.25


def engagement_score(url: str, text: str) -> float:
    """Heuristic engagement score from URL patterns."""
    lower_url = url.lower()
    lower_text = text.lower()
    score = 0.25
    if "/r/" in lower_url:
        score += 0.2
    if "/comments/" in lower_url:
        score += 0.2
    if "/status/" in lower_url:
        score += 0.14
    if re.search(r"discussion|thread|comments|replies", lower_text):
        score += 0.12
    return clamp01(score)


def rank_score(relevance: float, recency: float, engagement: float, richness: float) -> float:
    """Composite rank score."""
    return clamp01(relevance * 0.42 + recency * 0.32 + engagement * 0.14 + richness * 0.12)
