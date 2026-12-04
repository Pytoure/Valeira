"""Pipeline state — the single contract between all LangGraph nodes."""

from typing import Annotated, TypedDict


def _replace(existing, new):
    """Reducer: new value replaces old (default LangGraph behavior for non-annotated)."""
    return new


def _append_lists(existing, new):
    """Reducer: append new items to existing list."""
    if existing is None:
        return new or []
    return existing + (new or [])


class PipelineState(TypedDict, total=False):
    session_id: str
    topic: str
    narrative_count: int

    keywords: list[str]
    angles: list[str]

    serp_results: list[dict]  # serialized SerpResult dicts

    posts: list[dict]  # serialized CollectedPost dicts
    coverage: dict  # serialized CoverageStats

    analyses: list[dict]  # serialized PostAnalysis dicts
    cards: list[dict]  # serialized SocialCard dicts

    narratives: list[dict]  # serialized SocialNarrative dicts
    brief: dict  # serialized ExecutiveBrief

    map_nodes: list[dict]
    map_edges: list[dict]
    tape: list[dict]
    clusters: list[dict]

    step: str
    progress: float
    events: Annotated[list[dict], _append_lists]  # SSE events — append-only
    perf_marks: Annotated[list[dict], _append_lists]
    error: str | None
