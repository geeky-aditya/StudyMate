"""FastAPI application entrypoint for StudyMate AI."""

from __future__ import annotations

import os
from pathlib import Path
from typing import Literal, Optional

from dotenv import load_dotenv
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

load_dotenv(Path(__file__).resolve().parent / ".env")

from agent.graph import study_agent_graph  # noqa: E402
from tools.pdf_reader import (  # noqa: E402
    extract_and_store_pdf,
    get_document,
    list_documents,
)

app = FastAPI(title="StudyMate AI API", version="1.0.0")

frontend_origin = os.getenv("FRONTEND_ORIGIN", "http://localhost:3000")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[frontend_origin, "http://localhost:5173", "*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ChatTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1)
    docId: Optional[str] = None
    history: list[ChatTurn] = Field(default_factory=list)


class SummaryRequest(BaseModel):
    docId: Optional[str] = None
    focus: Literal["comprehensive", "exam_cram", "key_concepts"] = "comprehensive"


class QuizRequest(BaseModel):
    docId: Optional[str] = None
    numQuestions: int = Field(default=5, ge=3, le=10)
    difficulty: Literal["foundational", "exam_level"] = "foundational"


@app.get("/api/health")
async def health_check():
    return {
        "status": "ok",
        "documentsLoaded": len(list_documents()),
    }


@app.get("/api/documents")
async def get_documents():
    return {"documents": list_documents()}


@app.post("/api/upload-pdf", status_code=201)
async def upload_pdf(file: UploadFile = File(...)):
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only PDF (.pdf) files are supported.")

    file_bytes = await file.read()
    try:
        doc = extract_and_store_pdf(file_bytes, file.filename)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return {
        "docId": doc["id"],
        "filename": doc["filename"],
        "sizeBytes": doc["sizeBytes"],
        "pageCount": doc["pageCount"],
        "wordCount": doc["wordCount"],
        "charCount": doc["charCount"],
        "preview": doc["preview"],
        "uploadedAt": doc["uploadedAt"],
    }


@app.post("/api/agent/chat")
async def agent_chat(payload: ChatRequest):
    try:
        active_doc = get_document(payload.docId)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    try:
        result = await study_agent_graph.ainvoke(
            {
                "user_message": payload.message,
                "doc_id": active_doc["id"],
                "history": [turn.model_dump() for turn in payload.history],
                "trace": [],
            }
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    return {
        "docId": active_doc["id"],
        "filename": active_doc["filename"],
        "reply": result.get("final_reply", ""),
        "selectedTool": result.get("selected_tool"),
        "routingReason": result.get("routing_reason"),
        "discoveredTools": result.get("discovered_tools", []),
        "summary": result.get("structured_summary"),
        "quiz": result.get("structured_quiz"),
        "trace": result.get("trace", []),
    }


@app.post("/api/summary")
async def generate_summary(payload: SummaryRequest):
    try:
        active_doc = get_document(payload.docId)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    try:
        result = await study_agent_graph.ainvoke(
            {
                "user_message": f"Generate a {payload.focus} summary of {active_doc['filename']}.",
                "doc_id": active_doc["id"],
                "preferred_tool": "generate_summary",
                "tool_options": {"focus": payload.focus},
                "trace": [],
            }
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    return {
        "docId": active_doc["id"],
        "filename": active_doc["filename"],
        "focus": payload.focus,
        "summary": result.get("structured_summary"),
        "selectedTool": result.get("selected_tool"),
        "trace": result.get("trace", []),
    }


@app.post("/api/quiz")
async def generate_quiz(payload: QuizRequest):
    try:
        active_doc = get_document(payload.docId)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    try:
        result = await study_agent_graph.ainvoke(
            {
                "user_message": f"Generate a {payload.numQuestions}-question quiz.",
                "doc_id": active_doc["id"],
                "preferred_tool": "generate_quiz",
                "tool_options": {
                    "numQuestions": payload.numQuestions,
                    "difficulty": payload.difficulty,
                },
                "trace": [],
            }
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    return {
        "docId": active_doc["id"],
        "filename": active_doc["filename"],
        "quiz": result.get("structured_quiz"),
        "selectedTool": result.get("selected_tool"),
        "trace": result.get("trace", []),
    }
