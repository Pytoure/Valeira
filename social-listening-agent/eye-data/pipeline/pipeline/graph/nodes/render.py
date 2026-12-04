"""Render node — knowledge graph, tape, clusters from narratives + cards."""

from pipeline.graph.state import PipelineState
from pipeline.rendering import build_clusters, build_narrative_map, build_tape


async def render_node(state: PipelineState) -> dict:
    cards = state.get("cards", [])
    narratives = state.get("narratives", [])
    events: list[dict] = []

    if not narratives and not cards:
        return {
            "step": "render",
            "progress": 0.95,
            "map_nodes": [],
            "map_edges": [],
            "tape": [],
            "clusters": [],
            "events": [{"type": "warn", "payload": {"message": "No data to render"}}],
        }

    nodes, edges = build_narrative_map(cards, narratives)
    tape = build_tape(cards)
    clusters = build_clusters(narratives)

    events.append({"type": "render.done", "payload": {
        "nodes": len(nodes),
        "edges": len(edges),
        "tape": len(tape),
        "clusters": len(clusters),
    }})

    return {
        "step": "render",
        "progress": 0.95,
        "map_nodes": nodes,
        "map_edges": edges,
        "tape": tape,
        "clusters": clusters,
        "events": events,
    }
