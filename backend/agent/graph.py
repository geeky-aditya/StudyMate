"""Compiled LangGraph StateGraph orchestrating StudyMate AI MCP tools."""

from __future__ import annotations

from langgraph.graph import END, START, StateGraph

from .nodes import (
    discover_mcp_tools_node,
    execute_mcp_tool_node,
    route_intent_node,
    synthesize_response_node,
)
from .state import StudyAgentState


def build_study_graph():
    builder = StateGraph(StudyAgentState)
    builder.add_node("discover_mcp_tools", discover_mcp_tools_node)
    builder.add_node("route_intent", route_intent_node)
    builder.add_node("execute_mcp_tool", execute_mcp_tool_node)
    builder.add_node("synthesize_response", synthesize_response_node)

    builder.add_edge(START, "discover_mcp_tools")
    builder.add_edge("discover_mcp_tools", "route_intent")
    builder.add_edge("route_intent", "execute_mcp_tool")
    builder.add_edge("execute_mcp_tool", "synthesize_response")
    builder.add_edge("synthesize_response", END)

    return builder.compile()


study_agent_graph = build_study_graph()
