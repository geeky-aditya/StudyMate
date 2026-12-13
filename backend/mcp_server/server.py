"""Real MCP server exposing StudyMate AI tools over stdio transport."""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Literal, Optional

from dotenv import load_dotenv
from mcp.server.fastmcp import FastMCP

# Ensure backend root is importable when launched via stdio subprocess
BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

load_dotenv(BACKEND_DIR / ".env")

from tools.pdf_reader import get_document  # noqa: E402
from tools.study_tools import (  # noqa: E402
    answer_from_notes as run_answer_from_notes,
    generate_quiz_from_notes,
    generate_summary_from_notes,
)

mcp = FastMCP("studymate-mcp-server")


@mcp.tool()
def read_pdf(doc_id: Optional[str] = None, max_chars: int = 12000) -> str:
    """Extract and return metadata and text content from the uploaded PDF."""
    doc = get_document(doc_id)
    text = doc["text"]
    excerpt = (
        f"{text[:max_chars]}\n\n[Truncated after {max_chars} characters]"
        if len(text) > max_chars
        else text
    )
    return json.dumps(
        {
            "docId": doc["id"],
            "filename": doc["filename"],
            "pageCount": doc["pageCount"],
            "wordCount": doc["wordCount"],
            "charCount": doc["charCount"],
            "excerpt": excerpt,
        }
    )


@mcp.tool()
def generate_summary(
    doc_id: Optional[str] = None,
    focus: Literal["comprehensive", "exam_cram", "key_concepts"] = "comprehensive",
) -> str:
    """Generate a structured summary from the extracted PDF study notes."""
    doc = get_document(doc_id)
    summary = generate_summary_from_notes(doc["text"], doc["filename"], focus=focus)
    return json.dumps(
        {
            "docId": doc["id"],
            "filename": doc["filename"],
            "focus": focus,
            "summary": summary,
        }
    )


@mcp.tool()
def generate_quiz(
    doc_id: Optional[str] = None,
    num_questions: int = 5,
    difficulty: Literal["foundational", "exam_level"] = "foundational",
) -> str:
    """Generate multiple-choice practice questions from the uploaded PDF notes."""
    doc = get_document(doc_id)
    quiz = generate_quiz_from_notes(
        doc["text"],
        doc["filename"],
        num_questions=num_questions,
        difficulty=difficulty,
    )
    return json.dumps(
        {
            "docId": doc["id"],
            "filename": doc["filename"],
            "quiz": quiz,
        }
    )


@mcp.tool()
def answer_from_notes(
    question: str,
    doc_id: Optional[str] = None,
    history_json: str = "[]",
) -> str:
    """Answer a student question using the extracted content from the uploaded PDF."""
    doc = get_document(doc_id)
    history = json.loads(history_json) if history_json else []
    answer = run_answer_from_notes(
        doc["text"], doc["filename"], question=question, history=history
    )
    return json.dumps(
        {
            "docId": doc["id"],
            "filename": doc["filename"],
            "answer": answer,
        }
    )


if __name__ == "__main__":
    mcp.run(transport="stdio")
