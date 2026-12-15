tudyMate AI
StudyMate AI is an AI-powered study assistant that helps students turn their study PDFs into interactive learning material. Students can upload notes, ask questions about their content, generate structured summaries, and create practice quizzes at different difficulty levels.

The application uses an AI-agent workflow on the backend. It interprets a student's request, selects the appropriate study tool, executes that tool using the uploaded document's extracted text, and returns a response to the frontend. This allows the same interface to support different study tasks, such as answering questions, summarizing notes, and generating quizzes.
Tech Stack
Frontend
- React 19 – Builds the interactive user interface.
- TypeScript – Adds static typing to the frontend code.
- Vite – Provides the frontend development server and production build.
- Tailwind CSS – Styles the application.
- Axios – Sends HTTP requests from the frontend to the backend.
- Lucide React – Provides interface icons.
- Motion – Supports UI animations and transitions.
Backend
- Node.js – Runs the server-side application.
- Express.js – Provides the REST API and serves the built frontend in production.
- TypeScript – Used to implement the backend, agent workflow, and study tools.
- tsx – Runs the TypeScript server.
- Multer – Handles PDF file uploads.
- unpdf – Extracts text from uploaded PDF documents.
- Zod – Supports schema validation.
- Model Context Protocol (MCP) SDK – Exposes study tools through an MCP server.
AI and Agent Workflow
- Google Gemini API (@google/genai) – Supports AI-powered study responses and content generation.
- OpenAI API – Also supported by the study workflow when an OpenAI API key is configured.
- Tool-based agent workflow – Routes requests to the relevant tool: answering questions from notes, generating summaries, generating quizzes, or reading PDF information.
- MCP tools – Provide the agent with structured access to the study functions.
Main Features
- Upload PDF study material and extract its text.
- Ask questions and receive answers based on uploaded notes.
- Generate structured summaries, including exam-focused and key-concept summaries.
- Generate multiple-choice quizzes with foundational or exam-level difficulty.
- Use an AI agent to identify the appropriate study task and invoke the corresponding tool.
- View and manage uploaded documents during the active server session.
Application Architecture
The React frontend communicates with the Express backend through API endpoints. The backend processes uploaded PDFs, keeps the extracted document text available to the study workflow, and uses the agent to select and execute the relevant MCP study tool. The result is then returned to the frontend and displayed in the appropriate view.

The project is configured so that the Express server can serve the built React frontend and backend API from the same application in production.
Live Demo
https://studymate-ooy2.onrender.com
