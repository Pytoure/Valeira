"""Pydantic models for structured LLM outputs across pipeline stages."""

from pydantic import BaseModel, Field


# ── Plan ──────────────────────────────────────────────────────────────

class PlanOutput(BaseModel):
    keywords: list[str] = Field(..., min_length=1, max_length=10)
    angles: list[str] | None = None


# ── Summaries ─────────────────────────────────────────────────────────

class SummaryItem(BaseModel):
    id: str
    bullets: list[str] = Field(..., min_length=1, max_length=8)
    entities: list[str] | None = None
    catalysts: list[str] | None = None
    sentiment: str | None = None  # bullish/bearish/mixed/neutral
    confidence: float | None = None


class SummariesOutput(BaseModel):
    items: list[SummaryItem]


# ── Categorize (post classification) ─────────────────────────────────

class PostCategorization(BaseModel):
    postId: str
    category: str
    summary: str
    sentiment: str  # positive/negative/mixed/neutral
    relevance: str  # yes/no
    relevanceReason: str | None = None
    sentimentConfidence: float | None = None
    importance: float | None = None
    urgency: float | None = None
    reason: str | None = None
    tags: list[str] = Field(default_factory=list)


class CategorizeBatchOutput(BaseModel):
    items: list[PostCategorization]


# ── Synthesize (narratives + brief from post summaries) ───────────────

class NarrativeItem(BaseModel):
    title: str
    summary: str
    category: str
    sentimentLean: str  # positive/negative/mixed/neutral
    confidence: float
    momentum: str  # rising/steady/fading
    postIds: list[str] = Field(default_factory=list)


class BriefOutput(BaseModel):
    topRisks: list[str] = Field(default_factory=list)
    topOpportunities: list[str] = Field(default_factory=list)
    recommendedActions: list[str] = Field(default_factory=list)
    whatChanged24h: str | None = None
    confidenceNote: str | None = None


class SynthesizeOutput(BaseModel):
    narratives: list[NarrativeItem]
    brief: BriefOutput


# ── Summarize categories (fallback) ──────────────────────────────────

class CategorySummary(BaseModel):
    category: str
    title: str
    summary: str
    sentimentLean: str
    confidence: float | None = None
    momentum: str | None = None


class CategorySummaryOutput(BaseModel):
    categories: list[CategorySummary]


# ── Artifacts (knowledge graph) ──────────────────────────────────────

class TapeItem(BaseModel):
    title: str
    source: str
    publishedAt: int | None = None
    tags: list[str] = Field(default_factory=list)
    evidenceId: str


class GraphNode(BaseModel):
    id: str
    type: str  # asset/event/source/entity
    label: str


class GraphEdge(BaseModel):
    id: str
    source: str = Field(..., alias="from")
    target: str = Field(..., alias="to")
    type: str  # mentions/co_moves/hypothesis/same_story
    confidence: float
    evidenceIds: list[str] = Field(default_factory=list)
    rationale: str | None = None

    model_config = {"populate_by_name": True}


class ClusterItem(BaseModel):
    title: str
    summary: str
    momentum: str
    evidenceIds: list[str] = Field(default_factory=list)
    related: list[str] = Field(default_factory=list)


class ArtifactsOutput(BaseModel):
    tape: list[TapeItem] = Field(default_factory=list)
    nodes: list[GraphNode] = Field(default_factory=list)
    edges: list[GraphEdge] = Field(default_factory=list)
    clusters: list[ClusterItem] = Field(default_factory=list)
    assistantMessage: str | None = None


# ── Impact (graph expansion) ─────────────────────────────────────────

class ImpactOutput(BaseModel):
    addNodes: list[GraphNode] = Field(default_factory=list)
    addEdges: list[GraphEdge] = Field(default_factory=list)
