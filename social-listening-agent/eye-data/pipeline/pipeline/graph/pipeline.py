"""LangGraph pipeline — sequential social intelligence analysis."""

from langgraph.graph import StateGraph, START, END

from pipeline.graph.state import PipelineState
from pipeline.graph.nodes.plan import plan_node
from pipeline.graph.nodes.search import search_node
from pipeline.graph.nodes.collect import collect_node
from pipeline.graph.nodes.rank import rank_node
from pipeline.graph.nodes.analyze import analyze_node
from pipeline.graph.nodes.synthesize import synthesize_node
from pipeline.graph.nodes.render import render_node
from pipeline.graph.nodes.persist import persist_node


def build_pipeline() -> StateGraph:
    """Build and compile the sequential pipeline graph."""
    graph = StateGraph(PipelineState)

    graph.add_node("plan", plan_node)
    graph.add_node("search", search_node)
    graph.add_node("collect", collect_node)
    graph.add_node("rank", rank_node)
    graph.add_node("analyze", analyze_node)
    graph.add_node("synthesize", synthesize_node)
    graph.add_node("render", render_node)
    graph.add_node("persist", persist_node)

    graph.add_edge(START, "plan")
    graph.add_edge("plan", "search")
    graph.add_edge("search", "collect")
    graph.add_edge("collect", "rank")
    graph.add_edge("rank", "analyze")
    graph.add_edge("analyze", "synthesize")
    graph.add_edge("synthesize", "render")
    graph.add_edge("render", "persist")
    graph.add_edge("persist", END)

    return graph.compile()
