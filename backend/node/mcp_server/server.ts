import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { documentStore } from '../tools/pdfReader.js';
import {
  answerFromNotes,
  compareTwoDocuments,
  generateQuizFromNotes,
  generateStudyPlanFromNotes,
  generateSummaryFromNotes,
  searchNotesPassages,
} from '../tools/studyTools.js';

function getActiveDocumentOrThrow(docId?: string) {
  const doc = documentStore.get(docId);
  if (!doc) {
    throw new Error(
      'No PDF study notes are currently loaded. Please upload a PDF file first.',
    );
  }
  return doc;
}

export function createStudyMateMcpServer(): McpServer {
  const server = new McpServer({
    name: 'studymate-mcp-server',
    version: '1.0.0',
  });

  server.registerTool(
    'read_pdf',
    {
      title: 'Read Uploaded PDF Notes',
      description:
        'Extract and return metadata and text content from the currently uploaded PDF study notes.',
      inputSchema: {
        docId: z.string().optional().describe('Optional document ID to inspect.'),
        maxChars: z
          .number()
          .int()
          .min(200)
          .max(50000)
          .optional()
          .describe('Maximum characters of extracted text to return.'),
      },
    },
    async ({ docId, maxChars }) => {
      const doc = getActiveDocumentOrThrow(docId);
      const limit = maxChars ?? 12000;
      const excerpt =
        doc.text.length > limit
          ? `${doc.text.slice(0, limit)}\n\n[Truncated after ${limit} characters]`
          : doc.text;

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              docId: doc.id,
              filename: doc.filename,
              pageCount: doc.pageCount,
              wordCount: doc.wordCount,
              charCount: doc.charCount,
              excerpt,
            }),
          },
        ],
      };
    },
  );

  server.registerTool(
    'generate_summary',
    {
      title: 'Generate Study Summary',
      description:
        'Generate a structured student-friendly summary with headings, key concepts, and takeaways from the uploaded PDF notes.',
      inputSchema: {
        docId: z.string().optional().describe('Optional document ID to summarize.'),
        focus: z
          .enum(['comprehensive', 'exam_cram', 'key_concepts'])
          .optional()
          .describe('Summary focus mode.'),
      },
    },
    async ({ docId, focus }) => {
      const doc = getActiveDocumentOrThrow(docId);
      const summary = await generateSummaryFromNotes(
        doc.text,
        doc.filename,
        focus ?? 'comprehensive',
      );
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              docId: doc.id,
              filename: doc.filename,
              focus: focus ?? 'comprehensive',
              summary,
            }),
          },
        ],
      };
    },
  );

  server.registerTool(
    'generate_quiz',
    {
      title: 'Generate Practice Quiz',
      description:
        'Generate multiple-choice practice questions with 4 options, correct answer index, and explanations from the uploaded PDF notes.',
      inputSchema: {
        docId: z.string().optional().describe('Optional document ID to quiz on.'),
        numQuestions: z
          .number()
          .int()
          .min(3)
          .max(10)
          .optional()
          .describe('Number of multiple-choice questions to generate.'),
        difficulty: z
          .enum(['foundational', 'exam_level'])
          .optional()
          .describe('Difficulty level of the quiz.'),
      },
    },
    async ({ docId, numQuestions, difficulty }) => {
      const doc = getActiveDocumentOrThrow(docId);
      const quiz = await generateQuizFromNotes(
        doc.text,
        doc.filename,
        numQuestions ?? 5,
        difficulty ?? 'foundational',
      );
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              docId: doc.id,
              filename: doc.filename,
              quiz,
            }),
          },
        ],
      };
    },
  );

  server.registerTool(
    'answer_from_notes',
    {
      title: 'Answer Question From Notes',
      description:
        'Answer a student question grounded primarily in the extracted content of the uploaded PDF study notes.',
      inputSchema: {
        docId: z.string().optional().describe('Optional document ID to query.'),
        question: z.string().min(1).describe('The student question to answer.'),
        history: z
          .array(
            z.object({
              role: z.string(),
              content: z.string(),
            }),
          )
          .optional()
          .describe('Optional recent chat turns for conversational context.'),
        retrievedContext: z
          .string()
          .optional()
          .describe('Optional relevant excerpts retrieved by search_notes.'),
      },
    },
    async ({ docId, question, history, retrievedContext }) => {
      const doc = getActiveDocumentOrThrow(docId);
      const answer = await answerFromNotes(
        doc.text,
        doc.filename,
        question,
        history ?? [],
        retrievedContext,
      );
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              docId: doc.id,
              filename: doc.filename,
              answer,
            }),
          },
        ],
      };
    },
  );

  server.registerTool(
    'search_notes',
    {
      title: 'Search Notes Passages',
      description:
        'Search the uploaded PDF text for the most relevant verbatim passages and citations matching a query.',
      inputSchema: {
        docId: z.string().optional().describe('Optional document ID to search.'),
        query: z.string().min(1).describe('Keywords or question to match against notes.'),
        maxMatches: z.number().int().min(1).max(6).optional(),
      },
    },
    async ({ docId, query, maxMatches }) => {
      const doc = getActiveDocumentOrThrow(docId);
      const searchResult = searchNotesPassages(doc.text, query, maxMatches ?? 4);
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              docId: doc.id,
              filename: doc.filename,
              ...searchResult,
            }),
          },
        ],
      };
    },
  );

  server.registerTool(
    'generate_study_plan',
    {
      title: 'Generate Personalized Study Plan',
      description:
        'Create a structured day-by-day study schedule with active-recall tasks and self-check questions grounded in the uploaded PDF.',
      inputSchema: {
        docId: z.string().optional().describe('Optional document ID to plan around.'),
        timeframeDays: z.number().int().min(1).max(14).optional(),
        weakTopics: z.array(z.string()).optional(),
      },
    },
    async ({ docId, timeframeDays, weakTopics }) => {
      const doc = getActiveDocumentOrThrow(docId);
      const studyPlan = await generateStudyPlanFromNotes(doc.text, doc.filename, {
        timeframeDays: timeframeDays ?? 3,
        weakTopics: weakTopics ?? [],
      });
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              docId: doc.id,
              filename: doc.filename,
              studyPlan,
            }),
          },
        ],
      };
    },
  );

  server.registerTool(
    'compare_documents',
    {
      title: 'Compare Two Uploaded PDFs',
      description:
        'Compare two uploaded PDF study documents to highlight shared themes, key differences, and a combined study strategy.',
      inputSchema: {
        docId: z.string().optional().describe('Primary document ID.'),
        secondaryDocId: z
          .string()
          .optional()
          .describe('Second document ID to compare against the primary PDF.'),
      },
    },
    async ({ docId, secondaryDocId }) => {
      const primary = getActiveDocumentOrThrow(docId);
      const allDocs = documentStore.list();
      const targetSecondaryId =
        secondaryDocId && secondaryDocId !== primary.id
          ? secondaryDocId
          : allDocs.find((d) => d.id !== primary.id)?.id;

      if (!targetSecondaryId) {
        throw new Error(
          'Upload at least two PDF documents to compare notes across files.',
        );
      }

      const secondary = getActiveDocumentOrThrow(targetSecondaryId);
      const comparison = await compareTwoDocuments(
        { filename: primary.filename, text: primary.text },
        { filename: secondary.filename, text: secondary.text },
      );

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              docId: primary.id,
              secondaryDocId: secondary.id,
              comparison,
            }),
          },
        ],
      };
    },
  );

  return server;
}

export async function createConnectedMcpSession(): Promise<{
  client: Client;
  close: () => Promise<void>;
}> {
  const mcpServer = createStudyMateMcpServer();
  const client = new Client(
    {
      name: 'studymate-langgraph-client',
      version: '1.0.0',
    },
    {
      capabilities: {},
    },
  );

  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([
    mcpServer.connect(serverTransport),
    client.connect(clientTransport),
  ]);

  return {
    client,
    close: async () => {
      await client.close();
      await mcpServer.close();
    },
  };
}

// Allow standalone stdio MCP execution: `tsx server/mcp_server/server.ts`
const isDirectExecution =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1]?.endsWith('mcp_server/server.ts');

if (isDirectExecution) {
  const server = createStudyMateMcpServer();
  const transport = new StdioServerTransport();
  server.connect(transport).catch((err) => {
    console.error('Failed to start StudyMate MCP stdio server:', err);
    process.exit(1);
  });
}
