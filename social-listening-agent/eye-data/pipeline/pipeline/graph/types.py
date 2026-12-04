"""Shared domain types used across pipeline nodes."""

from dataclasses import dataclass, field


# Note: SerpResult lives in brightdata/serp.py (the only consumer).
# Pipeline domain types start with CollectedPost.


@dataclass
class CollectedPost:
    post_id: str
    evidence_id: str
    platform: str  # reddit / x / linkedin / other
    author: str | None
    url: str
    title: str | None
    excerpt: str | None
    timestamp: int  # unix ms
    observed_at: int  # unix ms
    query_keyword: str | None = None
    query_keywords: list[str] = field(default_factory=list)
    # Scores (0-1)
    relevance_score: float = 0.0
    recency_score: float = 0.0
    engagement_score: float = 0.0
    text_richness_score: float = 0.0
    rank_score: float = 0.0
    source: str = ""  # raw source identifier



ICON_KEYS = (
    "pricing", "performance", "reliability", "support",
    "feature_gap", "feature_request", "integration", "compliance",
    "trust", "community_love", "switching_intent", "noise",
)

SENTIMENT_LABELS = ("positive", "negative", "mixed", "neutral")


@dataclass
class PostAnalysis:
    post_id: str
    sentiment_label: str  # positive / negative / mixed / neutral
    sentiment_confidence: float
    key_takeaway: str
    risk_tags: list[str] = field(default_factory=list)
    opportunity_tags: list[str] = field(default_factory=list)
    narrative_candidates: list[str] = field(default_factory=list)
    icon_key: str = "noise"
    evidence_quality: float = 0.0
    classifier_meta: dict = field(default_factory=dict)


@dataclass
class SocialCard:
    post_id: str
    evidence_id: str
    card_type: str  # rich
    platform: str
    author: str | None
    timestamp: int
    url: str
    excerpt: str | None
    query_keyword: str | None = None
    query_keywords: list[str] = field(default_factory=list)
    sentiment_label: str = "neutral"
    sentiment_confidence: float = 0.0
    key_takeaway: str = ""
    risk_tags: list[str] = field(default_factory=list)
    opportunity_tags: list[str] = field(default_factory=list)
    narrative_ids: list[str] = field(default_factory=list)
    icon_key: str = "noise"
    evidence_quality: float = 0.0



@dataclass
class SocialNarrative:
    narrative_id: str
    title: str
    summary: str
    sentiment_lean: str  # positive / negative / mixed / neutral
    confidence: float
    momentum: str  # rising / steady / fading
    post_count: int
    top_post_ids: list[str] = field(default_factory=list)
    icon_key: str = "noise"



@dataclass
class ExecutiveBrief:
    sentiment_distribution: dict[str, float] = field(default_factory=dict)
    top_risks: list[str] = field(default_factory=list)
    top_opportunities: list[str] = field(default_factory=list)
    recommended_actions: list[str] = field(default_factory=list)
    confidence_note: str = ""
    coverage: dict = field(default_factory=dict)
    what_changed_24h: str | None = None



@dataclass
class GraphNode:
    id: str
    type: str  # asset / event / source / entity
    label: str


@dataclass
class GraphEdge:
    id: str
    source: str
    target: str
    type: str  # mentions / co_moves / hypothesis / same_story
    confidence: float
    evidence_ids: list[str] = field(default_factory=list)
    rationale: str | None = None


@dataclass
class TapeItem:
    id: str
    title: str
    source: str
    published_at: int | None
    tags: list[str] = field(default_factory=list)
    evidence_id: str = ""


@dataclass
class StoryCluster:
    id: str
    title: str
    summary: str
    momentum: str  # rising / steady / fading
    evidence_ids: list[str] = field(default_factory=list)
    related: list[str] = field(default_factory=list)



@dataclass
class CoverageStats:
    total_collected: int = 0
    by_platform: dict[str, int] = field(default_factory=dict)



@dataclass
class PerfMark:
    phase: str  # step / api / stage
    name: str
    started_at: float
    ended_at: float
    ms: float
    ok: bool
    details: dict = field(default_factory=dict)
