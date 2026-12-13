"""LangGraph state definition for StudyMate AI."""

from __future__ import annotations

from typing import Any, Literal, Optional, TypedDict

ToolName = Literal[
    "read_pdf",
    "generate_summary",
    "generate_quiz",
    "answer_from_notes",
]


class StudyAgentState(TypedDict, total=False):
    user_message: str
    doc_id: Optional[str]
    history: list[dict[str, str]]
    preferred_tool: Optional[ToolName]
    tool_options: dict[str, Any]
    discovered_tools: list[dict[str, str]]
    selected_tool: ToolName
    routing_reason: str
    tool_arguments: dict[str, Any]
    raw_tool_output: dict[str, Any]
    final_reply: str
    structured_summary: Optional[dict[str, Any]]
    structured_quiz: Optional[dict[str, Any]]
    trace: list[dict[str, str]]
