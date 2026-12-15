# StudyMate AI

An interactive full-stack AI study assistant powered by a multi-step agent workflow and Model Context Protocol (MCP) tools. StudyMate AI turns uploaded lecture PDFs into grounded Q&A, structured study guides, concept flashcards, practice quizzes, personalized study schedules, and cross-document comparisons.

**Live App:** [https://studymate-ooy2.onrender.com](https://studymate-ooy2.onrender.com)

---

## Features

- **Multi-Document PDF Workspace**
  - Upload and manage multiple PDF study files with automatic text extraction, page/word indexing, document previews, and quick switching.
- **Multi-Step AI Study Agent (Real-Time Streaming)**
  - Dynamically discovers tools from an MCP server, plans 1–2 tool chains per turn (such as searching for citations before answering, or summarizing and quizzing in one prompt), and streams every reasoning and tool-execution step live with per-node timings.
  - Includes an expandable **Agent Trace**, an interactive **MCP Tools** catalog, markdown formatting, and contextual follow-up prompts.
- **Structured Summaries & Concept Flashcards**
  - Generates study guides in three focus modes (`Comprehensive`, `Exam Cram`, `Key Concepts`) with overviews, key terms, structured sections, and takeaways.
  - Converts key concepts into flip-style interactive **Flashcards** and supports one-click copy or `.md` download.
- **Practice Quiz Generator & Adaptive Feedback Loop**
  - Creates customizable multiple-choice quizzes (`Foundational` or `Exam Level`) with instant grading, an accuracy score ring, missed-question filtering, and answer explanations.
  - Connects directly back to the AI agent so students can send missed topics straight to **AI Chat** for explanations or into the **Study Planner** for targeted revision.
- **Study Planner & Cross-PDF Comparison**
  - Builds multi-day study schedules (`1 Day Cram`, `3 Days`, `7 Days`) with interactive session checklists and revealable self-check questions.
  - Compares any two uploaded PDFs side by side to highlight shared themes, key differences, and a combined study strategy.

---

## Agent & MCP Architecture

Every request runs through a four-stage state pipeline connected to an MCP server:

```text
User Request
   │
   ▼
[1. discover_mcp_tools] ──► Discovers all registered tools from the MCP server
   │
   ▼
[2. route_intent]       ──► Plans a 1–2 step MCP tool chain and arguments
   │
   ▼
[3. execute_mcp_tool]   ──► Executes each MCP tool and passes intermediate context
   │
   ▼
[4. synthesize_response]──► Formats markdown reply, structured artifacts & follow-ups
```

### MCP Tools

| Tool Name | Role |
| :--- | :--- |
| `read_pdf` | Retrieves document metadata and extracted text excerpts |
| `search_notes` | Finds and ranks relevant verbatim passages for grounded citations |
| `answer_from_notes` | Answers questions grounded in the PDF content and retrieved passages |
| `generate_summary` | Generates structured study guides and key concept definitions |
| `generate_quiz` | Generates 4-option multiple-choice quizzes with explanations |
| `generate_study_plan` | Creates a day-by-day revision schedule with checkpoint questions |
| `compare_documents` | Compares two uploaded PDFs for shared themes and differences |

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Axios, Lucide React, Motion
- **Backend:** Node.js, Express, TypeScript (`tsx`), `@modelcontextprotocol/sdk`, `multer`, `unpdf`, `zod` (with an alternative Python FastAPI, LangGraph, FastMCP, and PyPDF backend in `backend/`)
- **AI Integration:** OpenAI (`gpt-4o-mini`) with Server-Sent Events (SSE) for real-time agent streaming
- **Hosting:** Deployed as a single full-stack web service on Render
