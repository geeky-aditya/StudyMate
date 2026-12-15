import dotenv from 'dotenv';
import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'node:path';
import multer from 'multer';
import { z } from 'zod';
import { runStudyAgent } from './node/agent/graph.js';
import { createConnectedMcpSession } from './node/mcp_server/server.js';
import { documentStore, extractAndStorePdf } from './node/tools/pdfReader.js';

dotenv.config({ path: path.resolve(process.cwd(), 'backend/.env') });

const PORT = Number(process.env.PORT || 3000);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 20 * 1024 * 1024, // 20 MB limit
  },
  fileFilter: (_req, file, cb) => {
    const isPdfMime = file.mimetype === 'application/pdf';
    const isPdfExt = file.originalname.toLowerCase().endsWith('.pdf');
    if (!isPdfMime && !isPdfExt) {
      cb(new Error('Only PDF (.pdf) files are supported.'));
      return;
    }
    cb(null, true);
  },
});

const chatSchema = z.object({
  message: z.string().trim().min(1, 'Please enter a message or question.'),
  docId: z.string().optional(),
  secondaryDocId: z.string().optional(),
  weakTopics: z.array(z.string()).optional(),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string(),
      }),
    )
    .optional(),
});

const summarySchema = z.object({
  docId: z.string().optional(),
  focus: z.enum(['comprehensive', 'exam_cram', 'key_concepts']).optional(),
});

const quizSchema = z.object({
  docId: z.string().optional(),
  numQuestions: z.number().int().min(3).max(10).optional(),
  difficulty: z.enum(['foundational', 'exam_level']).optional(),
});

const studyPlanSchema = z.object({
  docId: z.string().optional(),
  timeframeDays: z.number().int().min(1).max(14).optional(),
  weakTopics: z.array(z.string()).optional(),
});

const compareSchema = z.object({
  docId: z.string().optional(),
  secondaryDocId: z.string().optional(),
});

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // CORS support for local separated frontend dev if needed
  app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });

  app.get('/api/health', async (_req: Request, res: Response) => {
    try {
      const { client, close } = await createConnectedMcpSession();
      try {
        const { tools } = await client.listTools();
        res.json({
          status: 'ok',
          provider: process.env.OPENAI_API_KEY?.trim() ? 'openai' : 'gemini',
          mcpTools: tools.map((t) => ({
            name: t.name,
            description: t.description ?? '',
          })),
          documentsLoaded: documentStore.list().length,
        });
      } finally {
        await close();
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Health check failed';
      res.status(500).json({ status: 'error', error: message });
    }
  });

  app.get('/api/documents', (_req: Request, res: Response) => {
    res.json({ documents: documentStore.list() });
  });

  app.delete('/api/documents/:docId', (req: Request, res: Response) => {
    const docId = String(req.params.docId ?? '');
    const deleted = documentStore.delete(docId);
    res.json({ deleted, documents: documentStore.list() });
  });

  app.post('/api/upload-pdf', (req: Request, res: Response) => {
    upload.single('file')(req, res, async (uploadErr: unknown) => {
      if (uploadErr) {
        const message =
          uploadErr instanceof Error ? uploadErr.message : 'File upload failed.';
        res.status(400).json({ error: message });
        return;
      }

      if (!req.file) {
        res.status(400).json({ error: 'Please select a PDF file to upload.' });
        return;
      }

      try {
        const stored = await extractAndStorePdf(
          req.file.buffer,
          req.file.originalname,
        );
        res.status(201).json({
          docId: stored.id,
          filename: stored.filename,
          sizeBytes: stored.sizeBytes,
          pageCount: stored.pageCount,
          wordCount: stored.wordCount,
          charCount: stored.charCount,
          preview: stored.preview,
          uploadedAt: stored.uploadedAt,
        });
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Could not process PDF file.';
        res.status(400).json({ error: message });
      }
    });
  });

  app.post('/api/agent/chat', async (req: Request, res: Response) => {
    const parsed = chatSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid chat request.',
      });
      return;
    }

    const activeDoc = documentStore.get(parsed.data.docId);
    if (!activeDoc) {
      res.status(400).json({
        error: 'Please upload a PDF document before asking StudyMate AI.',
      });
      return;
    }

    try {
      const result = await runStudyAgent({
        message: parsed.data.message,
        docId: activeDoc.id,
        secondaryDocId: parsed.data.secondaryDocId,
        history: parsed.data.history ?? [],
        toolOptions: parsed.data.weakTopics
          ? { weakTopics: parsed.data.weakTopics }
          : undefined,
      });

      res.json({
        docId: activeDoc.id,
        filename: activeDoc.filename,
        reply: result.reply,
        selectedTool: result.selectedTool,
        executedTools: result.executedTools,
        routingReason: result.routingReason,
        discoveredTools: result.discoveredTools,
        summary: result.summary,
        quiz: result.quiz,
        studyPlan: result.studyPlan,
        comparison: result.comparison,
        followUpSuggestions: result.followUpSuggestions,
        trace: result.trace,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to process agent request.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/agent/chat/stream', async (req: Request, res: Response) => {
    const parsed = chatSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid chat request.',
      });
      return;
    }

    const activeDoc = documentStore.get(parsed.data.docId);
    if (!activeDoc) {
      res.status(400).json({
        error: 'Please upload a PDF document before asking StudyMate AI.',
      });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sendEvent = (event: string, data: unknown) => {
      if (res.writableEnded) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    try {
      const result = await runStudyAgent({
        message: parsed.data.message,
        docId: activeDoc.id,
        secondaryDocId: parsed.data.secondaryDocId,
        history: parsed.data.history ?? [],
        toolOptions: parsed.data.weakTopics
          ? { weakTopics: parsed.data.weakTopics }
          : undefined,
        onTrace: (step) => {
          sendEvent('trace', step);
        },
      });

      sendEvent('result', {
        docId: activeDoc.id,
        filename: activeDoc.filename,
        reply: result.reply,
        selectedTool: result.selectedTool,
        executedTools: result.executedTools,
        routingReason: result.routingReason,
        discoveredTools: result.discoveredTools,
        summary: result.summary,
        quiz: result.quiz,
        studyPlan: result.studyPlan,
        comparison: result.comparison,
        followUpSuggestions: result.followUpSuggestions,
        trace: result.trace,
      });
      res.end();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to process agent request.';
      sendEvent('error', { error: message });
      res.end();
    }
  });

  app.post('/api/summary', async (req: Request, res: Response) => {
    const parsed = summarySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid summary request.',
      });
      return;
    }

    const activeDoc = documentStore.get(parsed.data.docId);
    if (!activeDoc) {
      res.status(400).json({
        error: 'Please upload a PDF document before generating a summary.',
      });
      return;
    }

    try {
      const focus = parsed.data.focus ?? 'comprehensive';
      const result = await runStudyAgent({
        message: `Generate a ${focus} study summary of ${activeDoc.filename}.`,
        docId: activeDoc.id,
        preferredTool: 'generate_summary',
        toolOptions: { focus },
      });

      res.json({
        docId: activeDoc.id,
        filename: activeDoc.filename,
        focus,
        summary: result.summary,
        selectedTool: result.selectedTool,
        trace: result.trace,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to generate summary.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/quiz', async (req: Request, res: Response) => {
    const parsed = quizSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid quiz request.',
      });
      return;
    }

    const activeDoc = documentStore.get(parsed.data.docId);
    if (!activeDoc) {
      res.status(400).json({
        error: 'Please upload a PDF document before generating a quiz.',
      });
      return;
    }

    try {
      const numQuestions = parsed.data.numQuestions ?? 5;
      const difficulty = parsed.data.difficulty ?? 'foundational';
      const result = await runStudyAgent({
        message: `Generate a ${numQuestions}-question ${difficulty} quiz from ${activeDoc.filename}.`,
        docId: activeDoc.id,
        preferredTool: 'generate_quiz',
        toolOptions: { numQuestions, difficulty },
      });

      res.json({
        docId: activeDoc.id,
        filename: activeDoc.filename,
        quiz: result.quiz,
        selectedTool: result.selectedTool,
        trace: result.trace,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to generate quiz.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/study-plan', async (req: Request, res: Response) => {
    const parsed = studyPlanSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid study plan request.',
      });
      return;
    }

    const activeDoc = documentStore.get(parsed.data.docId);
    if (!activeDoc) {
      res.status(400).json({
        error: 'Please upload a PDF document before generating a study plan.',
      });
      return;
    }

    try {
      const timeframeDays = parsed.data.timeframeDays ?? 3;
      const weakTopics = parsed.data.weakTopics ?? [];
      const result = await runStudyAgent({
        message: `Create a ${timeframeDays}-day study plan for ${activeDoc.filename}.`,
        docId: activeDoc.id,
        preferredTool: 'generate_study_plan',
        toolOptions: { timeframeDays, weakTopics },
      });

      res.json({
        docId: activeDoc.id,
        filename: activeDoc.filename,
        studyPlan: result.studyPlan,
        selectedTool: result.selectedTool,
        trace: result.trace,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to generate study plan.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/compare', async (req: Request, res: Response) => {
    const parsed = compareSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid comparison request.',
      });
      return;
    }

    const activeDoc = documentStore.get(parsed.data.docId);
    if (!activeDoc) {
      res.status(400).json({
        error: 'Please upload a PDF document first.',
      });
      return;
    }

    try {
      const result = await runStudyAgent({
        message: `Compare ${activeDoc.filename} with another uploaded PDF.`,
        docId: activeDoc.id,
        secondaryDocId: parsed.data.secondaryDocId,
        preferredTool: 'compare_documents',
        toolOptions: { secondaryDocId: parsed.data.secondaryDocId },
      });

      res.json({
        docId: activeDoc.id,
        comparison: result.comparison,
        selectedTool: result.selectedTool,
        trace: result.trace,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to compare documents.';
      res.status(400).json({ error: message });
    }
  });

  // Error handler for unexpected JSON/API errors
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    res.status(500).json({ error: err.message || 'Internal server error' });
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`StudyMate AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start StudyMate AI server:', err);
  process.exit(1);
});
