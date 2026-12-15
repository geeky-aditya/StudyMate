"""PDF extraction and local document persistence shared between FastAPI and the MCP stdio server."""

from __future__ import annotations

import io
import json
import os
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

from pypdf import PdfReader

STORAGE_DIR = Path(
    os.getenv(
        "STUDYMATE_STORAGE_DIR",
        Path(__file__).resolve().parent.parent / ".studymate_storage",
    )
)
STORAGE_DIR.mkdir(parents=True, exist_ok=True)
INDEX_FILE = STORAGE_DIR / "index.json"


def _read_index() -> dict[str, Any]:
    if not INDEX_FILE.exists():
        return {"latest_doc_id": None, "documents": {}}
    return json.loads(INDEX_FILE.read_text(encoding="utf-8"))


def _write_index(index: dict[str, Any]) -> None:
    INDEX_FILE.write_text(json.dumps(index, indent=2), encoding="utf-8")


def extract_and_store_pdf(file_bytes: bytes, filename: str) -> dict[str, Any]:
    """Validate PDF bytes, extract text via PyPDF, and persist for MCP tool access."""
    if not file_bytes:
        raise ValueError("The uploaded file is empty.")

    if not file_bytes[:5] == b"%PDF-":
        raise ValueError("Invalid PDF file. Please upload a valid .pdf document.")

    try:
        reader = PdfReader(io.BytesIO(file_bytes))
    except Exception as exc:
        raise ValueError(f"Failed to parse PDF file: {exc}") from exc

    page_texts: list[str] = []
    for page in reader.pages:
        content = page.extract_text() or ""
        if content.strip():
            page_texts.append(content.strip())

    extracted_text = "\n\n".join(page_texts).strip()
    if len(extracted_text) < 10:
        raise ValueError(
            "No readable text was found in this PDF. Image-only scanned PDFs are not supported."
        )

    words = extracted_text.split()
    doc_id = str(uuid.uuid4())
    uploaded_at = datetime.now(timezone.utc).isoformat()
    preview = (
        f"{extracted_text[:520].rstrip()}..."
        if len(extracted_text) > 520
        else extracted_text
    )

    doc_record = {
        "id": doc_id,
        "filename": filename,
        "sizeBytes": len(file_bytes),
        "pageCount": max(1, len(reader.pages)),
        "wordCount": len(words),
        "charCount": len(extracted_text),
        "text": extracted_text,
        "preview": preview,
        "uploadedAt": uploaded_at,
    }

    doc_path = STORAGE_DIR / f"{doc_id}.json"
    doc_path.write_text(json.dumps(doc_record, ensure_ascii=False), encoding="utf-8")

    index = _read_index()
    index["latest_doc_id"] = doc_id
    index["documents"][doc_id] = {
        k: v for k, v in doc_record.items() if k != "text"
    }
    _write_index(index)

    return doc_record


def get_document(doc_id: Optional[str] = None) -> dict[str, Any]:
    """Retrieve a stored PDF document by ID, or fall back to the most recently uploaded PDF."""
    index = _read_index()
    target_id = doc_id or index.get("latest_doc_id")
    if not target_id:
        raise FileNotFoundError(
            "No PDF study notes are currently loaded. Please upload a PDF file first."
        )

    doc_path = STORAGE_DIR / f"{target_id}.json"
    if not doc_path.exists():
        raise FileNotFoundError(
            f"Document '{target_id}' could not be found. Please upload the PDF again."
        )

    return json.loads(doc_path.read_text(encoding="utf-8"))


def list_documents() -> list[dict[str, Any]]:
    """Return metadata for all uploaded PDF documents."""
    index = _read_index()
    docs = list(index.get("documents", {}).values())
    docs.sort(key=lambda d: d.get("uploadedAt", ""), reverse=True)
    return docs

