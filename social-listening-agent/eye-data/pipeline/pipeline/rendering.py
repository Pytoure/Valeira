"""Rendering — knowledge graph, tape, and story clusters from narratives + cards."""

from dataclasses import asdict

from pipeline.graph.types import GraphEdge, GraphNode, StoryCluster, TapeItem
from pipeline.scoring import clamp01
from pipeline.utils import truncate as _truncate


def build_narrative_map(
    cards: list[dict],
    narratives: list[dict],
) -> tuple[list[dict], list[dict]]:
    """Build graph nodes + edges from narratives and top cards.

    Returns: (nodes, edges)
    """
    # Narrative nodes
    narrative_nodes = [
        asdict(GraphNode(
            id=f"n_{n['narrative_id']}",
            type="entity",
            label=_truncate(n["title"], 30),
        ))
        for n in narratives
    ]

    # Post nodes — top cards by evidence quality
    top_cards = sorted(
        cards,
        key=lambda c: c.get("evidence_quality", 0),
        reverse=True,
    )[:16]

    post_nodes = [
        asdict(GraphNode(
            id=f"n_{c['post_id']}",
            type="event",
            label=_truncate(c.get("key_takeaway") or c.get("excerpt", ""), 34),
        ))
        for c in top_cards
    ]

    nodes = (narrative_nodes + post_nodes)[:26]
    node_ids = {n["id"] for n in nodes}

    # Edges: post → narrative (based on matching icon_key)
    edges: list[dict] = []
    narrative_by_icon: dict[str, str] = {}
    for n in narratives:
        icon = n.get("icon_key", "noise")
        if icon not in narrative_by_icon:
            narrative_by_icon[icon] = n["narrative_id"]

    for card in top_cards:
        post_node_id = f"n_{card['post_id']}"
        if post_node_id not in node_ids:
            continue
        # Link to narrative with matching icon_key
        icon = card.get("icon_key", "noise")
        nar_id = narrative_by_icon.get(icon)
        if not nar_id:
            # Fallback: link to first narrative
            nar_id = narratives[0]["narrative_id"] if narratives else None
        if not nar_id:
            continue
        nar_node_id = f"n_{nar_id}"
        if nar_node_id not in node_ids:
            continue
        edges.append(asdict(GraphEdge(
            id=f"e_{nar_id}_{card['post_id']}",
            source=post_node_id,
            target=nar_node_id,
            type="same_story",
            confidence=clamp01(0.35 + card.get("evidence_quality", 0) * 0.5),
            evidence_ids=[card.get("evidence_id", "")],
            rationale="Post contributes evidence to this narrative.",
        )))

    # Edges: narrative ↔ narrative (co_moves if same icon_key)
    for i in range(len(narratives) - 1):
        a, b = narratives[i], narratives[i + 1]
        if a.get("icon_key") != b.get("icon_key"):
            continue
        from_id = f"n_{a['narrative_id']}"
        to_id = f"n_{b['narrative_id']}"
        if from_id not in node_ids or to_id not in node_ids:
            continue
        edges.append(asdict(GraphEdge(
            id=f"e_sim_{a['narrative_id']}_{b['narrative_id']}",
            source=from_id,
            target=to_id,
            type="co_moves",
            confidence=0.24,
            evidence_ids=a.get("top_post_ids", [])[:1] + b.get("top_post_ids", [])[:1],
            rationale="Narratives show similar tag profile.",
        )))

    return nodes, edges[:40]


def build_tape(cards: list[dict]) -> list[dict]:
    """Build timeline from top rich cards."""
    rich = sorted(
        [c for c in cards if c.get("card_type") == "rich"],
        key=lambda c: c.get("evidence_quality", 0),
        reverse=True,
    )[:12]

    return [
        asdict(TapeItem(
            id=f"t{idx + 1}",
            title=_truncate(c.get("key_takeaway") or c.get("excerpt", ""), 170),
            source=c.get("platform", "other"),
            published_at=c.get("timestamp"),
            tags=list(dict.fromkeys(
                [c.get("icon_key", "noise")]
                + c.get("risk_tags", [])
                + c.get("opportunity_tags", [])
            ))[:5],
            evidence_id=c.get("evidence_id", ""),
        ))
        for idx, c in enumerate(rich)
    ]


def build_clusters(narratives: list[dict]) -> list[dict]:
    """Convert narratives to story clusters."""
    return [
        asdict(StoryCluster(
            id=f"c{idx + 1}",
            title=n["title"],
            summary=n["summary"],
            momentum=n.get("momentum", "steady"),
            evidence_ids=n.get("top_post_ids", []),
            related=[n.get("icon_key", "noise")],
        ))
        for idx, n in enumerate(narratives[:10])
    ]
