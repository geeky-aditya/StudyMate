"""LangGraph nodes that discover, select, and execute MCP tools via MCP ClientSession."""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path
from typing import Any

from langchain_core.messages import HumanMessage, SystemMessage
from langchain_openai import ChatOpenAI
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client
from pydantic import BaseModel, Field

from .state import StudyAgentState, ToolName

BACKEND_DIR = Path(__file__).resolve().parent.parent
MCP_SERVER_SCRIPT = BACKEND_DIR / "mcp_server" / "server.py"


class ToolRouteDecision(BaseModel):
    tool_name: ToolName = Field(
        description="The MCP tool to invoke: read_pdf, generate_summary, generate_quiz, or answer_from_notes"
    )
    reasoning: str = Field(description="Brief explanation for selecting this tool.")
    num_questions: int = Field(default=5, ge=3, le=10)
    difficulty: str = Field(default="foundational")
    focus: str = Field(default="comprehensive")


def _server_params() -> StdioServerParameters:
    return StdioServerParameters(
        command=sys.executable,
        args=[str(MCP_SERVER_SCRIPT)],
        env=dict(os.environ),
    )


async def discover_mcp_tools_node(state: StudyAgentState) -> StudyAgentState:
    """Connect to the StudyMate MCP server and dynamically discover available tools."""
    async with stdio_client(_server_params()) as (read_stream, write_stream):
        async with ClientSession(read_stream, write_stream) as session:
            await session.initialize()
            result = await session.list_tools()
            discovered = [
                {"name": t.name, "description": t.description or ""}
                for t in result.tools
            ]

    trace = list(state.get("trace", []))
    trace.append(
        {
            "node": "discover_mcp_tools",
            "detail": f"Discovered {len(discovered)} MCP tools via MCP ClientSession.",
        }
    )
    return {**state, "discovered_tools": discovered, "trace": trace}


async def route_intent_node(state: StudyAgentState) -> StudyAgentState:
    """Use OpenAI GPT-4o-mini to select the appropriate discovered MCP tool."""
    preferred = state.get("preferred_tool")
    doc_id = state.get("doc_id")
    options = state.get("tool_options", {})
    trace = list(state.get("trace", []))

    if preferred:
        tool_args: dict[str, Any] = {"doc_id": doc_id}
        if preferred == "generate_summary":
            tool_args["focus"] = options.get("focus", "comprehensive")
        elif preferred == "generate_quiz":
            tool_args["num_questions"] = int(options.get("numQuestions", 5))
            tool_args["difficulty"] = options.get("difficulty", "foundational")
        elif preferred == "answer_from_notes":
            tool_args["question"] = state.get("user_message", "")
            tool_args["history_json"] = json.dumps(state.get("history", []))

        trace.append(
            {
                "node": "route_intent",
                "detail": f"Selected MCP tool '{preferred}' for direct endpoint request.",
            }
        )
        return {
            **state,
            "selected_tool": preferred,
            "routing_reason": f"Workflow requested '{preferred}'.",
            "tool_arguments": tool_args,
            "trace": trace,
        }

    llm = ChatOpenAI(
        model=os.getenv("OPENAI_MODEL", "gpt-4o-mini"),
        temperature=0,
    ).with_structured_output(ToolRouteDecision)

    tools_desc = "\n".join(
        f"- {t['name']}: {t['description']}"
        for t in state.get("discovered_tools", [])
    )

    decision: ToolRouteDecision = await llm.ainvoke(  # type: ignore[assignment]
        [
            SystemMessage(
                content=(
                    "You are the routing node of the StudyMate AI LangGraph agent. "
                    "Select the single best MCP tool from the discovered tool list based on the student request."
                )
            ),
            HumanMessage(
                content=(
                    f"Available MCP Tools:\n{tools_desc}\n\n"
                    f"Student Request: {state.get('user_message', '')}"
                )
            ),
        ]
    )

    tool_args = {"doc_id": doc_id}
    if decision.tool_name == "answer_from_notes":
        tool_args["question"] = state.get("user_message", "")
        tool_args["history_json"] = json.dumps(state.get("history", []))
    elif decision.tool_name == "generate_quiz":
        tool_args["num_questions"] = decision.num_questions
        tool_args["difficulty"] = (
            "exam_level" if decision.difficulty == "exam_level" else "foundational"
        )
    elif decision.tool_name == "generate_summary":
        tool_args["focus"] = (
            decision.focus
            if decision.focus in {"comprehensive", "exam_cram", "key_concepts"}
            else "comprehensive"
        )

    trace.append(
        {
            "node": "route_intent",
            "detail": f"Selected '{decision.tool_name}' ({decision.reasoning})",
        }
    )

    return {
        **state,
        "selected_tool": decision.tool_name,
        "routing_reason": decision.reasoning,
        "tool_arguments": tool_args,
        "trace": trace,
    }


async def execute_mcp_tool_node(state: StudyAgentState) -> StudyAgentState:
    """Invoke the selected tool on the MCP server over stdio ClientSession."""
    tool_name = state["selected_tool"]
    tool_args = state.get("tool_arguments", {})

    async with stdio_client(_server_params()) as (read_stream, write_stream):
        async with ClientSession(read_stream, write_stream) as session:
            await session.initialize()
            result = await session.call_tool(tool_name, arguments=tool_args)

    if result.isError:
        raise RuntimeError(f"MCP tool '{tool_name}' execution failed.")

    text_chunks = [
        block.text for block in result.content if getattr(block, "type", None) == "text"
    ]
    raw_output = json.loads(text_chunks[0]) if text_chunks else {}

    trace = list(state.get("trace", []))
    trace.append(
        {
            "node": "execute_mcp_tool",
            "detail": f"Executed MCP tool '{tool_name}' successfully.",
        }
    )

    return {**state, "raw_tool_output": raw_output, "trace": trace}


async def synthesize_response_node(state: StudyAgentState) -> StudyAgentState:
    """Transform the MCP tool result into a clean, structured frontend response."""
    output = state.get("raw_tool_output", {})
    selected_tool = state["selected_tool"]
    reply = ""
    summary = None
    quiz = None

    if selected_tool == "answer_from_notes":
        reply = str(output.get("answer", ""))
    elif selected_tool == "generate_summary":
        summary = output.get("summary")
        if summary:
            reply = f"### {summary.get('title', 'Study Summary')}\n\n{summary.get('overview', '')}"
    elif selected_tool == "generate_quiz":
        quiz = output.get("quiz")
        if quiz:
            q_count = len(quiz.get("questions", []))
            reply = f"Generated a {q_count}-question practice quiz titled '{quiz.get('title', 'Practice Quiz')}'."
    elif selected_tool == "read_pdf":
        reply = (
            f"Loaded {output.get('filename')} ({output.get('pageCount')} pages, "
            f"{output.get('wordCount')} words)."
        )

    trace = list(state.get("trace", []))
    trace.append(
        {
            "node": "synthesize_response",
            "detail": "Formatted structured response for frontend.",
        }
    )

    return {
        **state,
        "final_reply": reply,
        "structured_summary": summary,
        "structured_quiz": quiz,
        "trace": trace,
    }
