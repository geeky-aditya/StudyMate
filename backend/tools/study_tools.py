"""OpenAI GPT-4o-mini powered study helper functions."""

from __future__ import annotations

import json
import os
from typing import Any, Literal

from openai import OpenAI

OPENAI_MODEL = os.getenv("OPENAI_MODEL", "gpt-4o-mini")


def _get_client() -> OpenAI:
    api_key = os.getenv("OPENAI_API_KEY")
    if not api_key:
        raise RuntimeError(
            "OPENAI_API_KEY is missing. Set it in backend/.env before calling AI tools."
        )
    return OpenAI(api_key=api_key)


def _truncate_notes(text: str, max_chars: int = 60000) -> str:
    if len(text) <= max_chars:
        return text
    return f"{text[:max_chars]}\n\n[Note: Document truncated for context window.]"


def generate_summary_from_notes(
    notes_text: str,
    filename: str,
    focus: Literal["comprehensive", "exam_cram", "key_concepts"] = "comprehensive",
) -> dict[str, Any]:
    """Generate a structured student-friendly JSON summary from PDF text."""
    client = _get_client()
    focus_directive = {
        "exam_cram": "Prioritize high-yield formulas, definitions, distinctions, and likely exam topics.",
        "key_concepts": "Focus heavily on core terminology, mental models, and conceptual relationships.",
        "comprehensive": "Provide a thorough, balanced breakdown covering every major section of the notes.",
    }.get(focus, "Provide a thorough, balanced breakdown.")

    completion = client.chat.completions.create(
        model=OPENAI_MODEL,
        response_format={"type": "json_object"},
        messages=[
            {
                "role": "system",
                "content": (
                    "You are an expert academic tutor creating clear, structured study summaries "
                    f"strictly from the student's uploaded PDF notes. {focus_directive} "
                    "Return valid JSON matching: "
                    '{"title": str, "overview": str, "keyConcepts": [{"term": str, "explanation": str}], '
                    '"sections": [{"heading": str, "points": [str]}], "takeaways": [str]}'
                ),
            },
            {
                "role": "user",
                "content": (
                    f"Filename: {filename}\n\nNotes:\n\"\"\"\n"
                    f"{_truncate_notes(notes_text)}\n\"\"\""
                ),
            },
        ],
    )

    content = completion.choices[0].message.content or "{}"
    return json.loads(content)


def generate_quiz_from_notes(
    notes_text: str,
    filename: str,
    num_questions: int = 5,
    difficulty: Literal["foundational", "exam_level"] = "foundational",
) -> dict[str, Any]:
    """Generate multiple-choice questions with 4 options and explanations."""
    client = _get_client()
    clamped_count = max(3, min(10, num_questions))
    difficulty_note = (
        "Write analytical, application-based university exam questions."
        if difficulty == "exam_level"
        else "Write clear foundational comprehension and recall questions."
    )

    completion = client.chat.completions.create(
        model=OPENAI_MODEL,
        response_format={"type": "json_object"},
        messages=[
            {
                "role": "system",
                "content": (
                    f"You are an academic assessment designer. Generate exactly {clamped_count} "
                    f"multiple-choice questions strictly from the uploaded notes. {difficulty_note} "
                    "Each question must have 4 options, a 0-based integer correctIndex (0-3), "
                    "an explanation, and a short topicTag. Return valid JSON matching: "
                    '{"title": str, "difficulty": str, "questions": [{"id": str, "question": str, '
                    '"options": [str, str, str, str], "correctIndex": int, "explanation": str, "topicTag": str}]}'
                ),
            },
            {
                "role": "user",
                "content": (
                    f"Filename: {filename}\nDifficulty: {difficulty}\n\nNotes:\n\"\"\"\n"
                    f"{_truncate_notes(notes_text)}\n\"\"\""
                ),
            },
        ],
    )

    content = completion.choices[0].message.content or "{}"
    quiz = json.loads(content)
    quiz["difficulty"] = difficulty
    return quiz


def answer_from_notes(
    notes_text: str,
    filename: str,
    question: str,
    history: list[dict[str, str]] | None = None,
) -> str:
    """Answer a student question grounded primarily in the uploaded PDF notes."""
    client = _get_client()
    messages: list[dict[str, str]] = [
        {
            "role": "system",
            "content": (
                "You are StudyMate AI, a precise academic tutor. Answer questions primarily using "
                "the student's uploaded PDF notes. Format clearly with headings and bullet points. "
                "If a detail is absent from the notes, state that explicitly before adding brief context."
            ),
        },
        {
            "role": "user",
            "content": f"Uploaded Study Notes ({filename}):\n\"\"\"\n{_truncate_notes(notes_text)}\n\"\"\"",
        },
    ]

    for turn in (history or [])[-6:]:
        role = "user" if turn.get("role") == "user" else "assistant"
        messages.append({"role": role, "content": turn.get("content", "")})

    messages.append({"role": "user", "content": question})

    completion = client.chat.completions.create(
        model=OPENAI_MODEL,
        messages=messages,  # type: ignore[arg-type]
    )

    return (completion.choices[0].message.content or "").strip()
