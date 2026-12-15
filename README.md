StudyMate AI
An interactive full-stack AI study assistant powered by a multi-step agent workflow and Model Context Protocol (MCP) tools.

StudyMate AI turns uploaded lecture PDFs into grounded Q&A, structured study guides, concept flashcards, practice quizzes, personalized study schedules, and cross-document comparisons.

Live App: https://studymate-ooy2.onrender.com
Features
1. Multi-Document PDF Workspace
- Upload and manage multiple PDF study files.
- Automatically extract and index document text by page and word.
- Preview documents and switch quickly between uploaded files.
2. Multi-Step AI Study Agent
- Dynamically discovers tools registered on the MCP server.
- Plans one- or two-step tool chains for each request.
- Handles workflows such as retrieving relevant passages before answering, or summarizing notes and generating a quiz in one prompt.
- Streams agent and tool-execution updates in real time, with per-node timings.
- Includes an expandable Agent Trace, an interactive MCP Tools catalog, Markdown responses, and contextual follow-up prompts.
3. Structured Summaries & Concept Flashcards
- Generate study guides in three focus modes:
  - Comprehensive – detailed coverage of the material.
  - Exam Cram – focused revision material.
  - Key Concepts – important concepts and definitions.
- Organize summaries into overviews, key terms, structured sections, and takeaways.
- Convert key concepts into interactive flip-style flashcards.
- Copy flashcards or download them as a Markdown (.md) file.
4. Practice Quiz Generator & Adaptive Feedback
- Generate customizable multiple-choice quizzes at Foundational or Exam Level difficulty.
- Get instant grading, an accuracy score, missed-question filtering, and answer explanations.
- Send missed topics to AI Chat for further explanation or to the Study Planner for targeted revision.
5. Study Planner & Cross-PDF Comparison
- Generate multi-day revision schedules:
  - 1 Day Cram
  - 3 Days
  - 7 Days
- Track progress using interactive session checklists.
- Reveal self-check questions for study sessions.
- Compare two uploaded PDFs side by side to identify shared themes, key differences, and a combined study strategy.
Agent & MCP Architecture
Every request passes through a four-stage agent pipeline connected to an MCP server:
User Request
     |
     v
[1. discover_mcp_tools]
     |  Discovers registered tools from the MCP server
     v
[2. route_intent]
     |  Plans a one- or two-step MCP tool chain and its arguments
     v
[3. execute_mcp_tool]
     |  Executes tools and passes intermediate context
     v
[4. synthesize_response]
        Formats the response, structured artifacts, and follow-ups
The agent can select and chain tools based on the user's request. For example, it can search notes for relevant passages before generating a grounded answer, or create a summary and quiz as part of a combined workflow.
MCP Tools
Tool	Role
read_pdf	Retrieves document metadata and extracted text excerpts.
search_notes	Finds and ranks relevant passages from uploaded notes for grounded citations.
answer_from_notes	Answers questions using PDF content and retrieved passages.
generate_summary	Generates structured study guides and key concept definitions.
generate_quiz	Generates four-option multiple-choice quizzes with explanations.
generate_study_plan	Creates day-by-day revision schedules with checkpoint questions.
compare_documents	Compares two uploaded PDFs to identify shared themes and differences.
Tech Stack
Frontend
- React 19
- TypeScript
- Vite
- Tailwind CSS v4
- Axios
- Lucide React
- Motion
Backend
- Node.js
- Express
- TypeScript (tsx)
- Model Context Protocol SDK (@modelcontextprotocol/sdk)
- Multer
- unpdf
- Zod
The repository also includes an alternative Python backend using FastAPI, LangGraph, FastMCP, and PyPDF.
AI Integration
- OpenAI (gpt-4o-mini)
- Server-Sent Events (SSE) for real-time agent streaming
Hosting
- Render
- Deployed as a single full-stack web service serving the frontend and backend.
Application Flow
1. A student uploads one or more lecture PDFs.
2. The backend extracts and indexes the PDF text.
3. The student submits a request through the StudyMate interface.
4. The agent discovers available MCP tools and selects the appropriate tool or tool chain.
5. The selected tools process the document content and return intermediate results.
6. The agent synthesizes the results into an answer or learning resource.
7. The frontend displays the response, generated study material, and relevant follow-up actions.
