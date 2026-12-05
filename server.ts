import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import {
  analyzeAndCreateConceptCard,
  dryRunCodeSimulation,
  evaluateAttemptSocratic,
  evaluateFinalUnderstandingAndRecommendation,
  generateVisualFromConceptCard,
  synthesizeSpeechTTS,
  transcribeAudioBuffer,
} from './server/ai.ts';
import {
  createAuthToken,
  hashPassword,
  requireAuth,
  verifyPassword,
  type AuthenticatedRequest,
} from './server/auth.ts';
import { db, recomputeUserProgress, UPLOADS_DIR } from './server/db.ts';
import { runJavaScriptInSandbox } from './server/sandbox.ts';
import {
  MAX_LEARNER_TURNS,
  type ConceptCardFull,
  type ConceptCardPublic,
  type DashboardStats,
  type LanguageMode,
  type LearningSession,
  type SessionMessage,
  type SessionMode,
  type SessionStatus,
  type UnderstandingLabel,
  type VisualPayload,
} from './src/types.ts';

const PORT = Number(process.env.PORT) || 3000;

const ALLOWED_UPLOAD_MIMES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

const audioUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

function toPublicConceptCard(full: ConceptCardFull): ConceptCardPublic {
  return {
    problemStatement: full.problemStatement,
    subject: full.subject,
    topic: full.topic,
    programmingLanguage: full.programmingLanguage ?? null,
    requiredConcepts: full.requiredConcepts ?? [],
    learningObjectiveEn: full.learningObjectiveEn,
    learningObjectiveHinglish: full.learningObjectiveHinglish,
    importantRulesOrFormulas: full.importantRulesOrFormulas ?? [],
    relevantExamples: full.relevantExamples ?? [],
    sourceBoundaries: full.sourceBoundaries,
  };
}

function formatErrorMessage(err: unknown): string {
  if (err instanceof Error) {
    if (err.message.includes('API_KEY_INVALID') || err.message.includes('PERMISSION_DENIED')) {
      return 'Gemini API key is missing or invalid. Check Settings > Secrets.';
    }
    if (err.message.includes('RESOURCE_EXHAUSTED')) {
      return 'AI quota limit reached. Please wait a moment and try again.';
    }
    return err.message;
  }
  return 'Unexpected server error.';
}

interface SessionRow {
  id: string;
  user_id: string;
  mode: string;
  subject: string;
  topic: string;
  programming_language: string | null;
  problem: string;
  source_type: string;
  attachment_name: string | null;
  attachment_mime: string | null;
  attachment_path: string | null;
  concept_card_json: string;
  current_turn: number;
  hints_used: number;
  clarification_used: number;
  session_status: string;
  understanding_label: string | null;
  assessment_explanation_en: string | null;
  assessment_explanation_hinglish: string | null;
  next_step_en: string | null;
  next_step_hinglish: string | null;
  next_practice_prompt: string | null;
  solution_revealed: number;
  study_seconds: number;
  created_at: string;
  updated_at: string;
}

interface MessageRow {
  id: string;
  session_id: string;
  role: string;
  kind: string;
  content_en: string;
  content_hinglish: string;
  code_snippet: string | null;
  visual_json: string | null;
  created_at: string;
}

function hydrateSession(row: SessionRow): LearningSession {
  const fullCard = JSON.parse(row.concept_card_json) as ConceptCardFull;
  const msgRows = db
    .prepare(
      `SELECT id, session_id, role, kind, content_en, content_hinglish, code_snippet, visual_json, created_at
       FROM session_messages
       WHERE session_id = ?
       ORDER BY created_at ASC, rowid ASC`
    )
    .all(row.id) as unknown as MessageRow[];

  const messages: SessionMessage[] = msgRows.map((m) => ({
    id: m.id,
    sessionId: m.session_id,
    role: m.role as SessionMessage['role'],
    kind: m.kind as SessionMessage['kind'],
    contentEn: m.content_en,
    contentHinglish: m.content_hinglish,
    codeSnippet: m.code_snippet,
    visualData: m.visual_json ? (JSON.parse(m.visual_json) as VisualPayload) : null,
    createdAt: m.created_at,
  }));

  const revealed = row.solution_revealed === 1;

  return {
    id: row.id,
    userId: row.user_id,
    mode: row.mode as SessionMode,
    subject: row.subject,
    topic: row.topic,
    programmingLanguage: row.programming_language,
    problem: row.problem,
    sourceType: row.source_type as LearningSession['sourceType'],
    attachmentName: row.attachment_name,
    attachmentMime: row.attachment_mime,
    attachmentUrl: row.attachment_path ? `/api/uploads/${row.attachment_path}` : null,
    conceptCard: toPublicConceptCard(fullCard),
    revealedConceptCard: revealed ? fullCard : null,
    currentTurn: row.current_turn,
    hintsUsed: row.hints_used,
    clarificationUsed: row.clarification_used,
    sessionStatus: row.session_status as SessionStatus,
    understandingLabel: (row.understanding_label as UnderstandingLabel | null) ?? null,
    assessmentExplanationEn: row.assessment_explanation_en,
    assessmentExplanationHinglish: row.assessment_explanation_hinglish,
    nextStepEn: row.next_step_en,
    nextStepHinglish: row.next_step_hinglish,
    nextPracticePrompt: row.next_practice_prompt,
    solutionRevealed: revealed,
    studySeconds: row.study_seconds,
    messages,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function insertMessage(params: {
  sessionId: string;
  role: SessionMessage['role'];
  kind: SessionMessage['kind'];
  contentEn: string;
  contentHinglish: string;
  codeSnippet?: string | null;
  visualData?: VisualPayload | null;
}): void {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO session_messages (
      id, session_id, role, kind, content_en, content_hinglish, code_snippet, visual_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    params.sessionId,
    params.role,
    params.kind,
    params.contentEn,
    params.contentHinglish,
    params.codeSnippet ?? null,
    params.visualData ? JSON.stringify(params.visualData) : null,
    now
  );
}

function buildSolutionMessageText(card: ConceptCardFull): { en: string; hinglish: string } {
  const enParts: string[] = [card.solutionExplanationEn];
  const hiParts: string[] = [card.solutionExplanationHinglish];

  if (card.codingDetails) {
    const cd = card.codingDetails;
    enParts.push(
      `\n**Algorithm (${cd.language})**\n` +
        cd.algorithmStepsEn.map((s, idx) => `${idx + 1}. ${s}`).join('\n')
    );
    enParts.push(
      `\n**Variables & Functions**\n` + cd.variablesAndFunctionsEn.map((v) => `- ${v}`).join('\n')
    );
    enParts.push(`\n**Key Syntax Notes**\n` + cd.syntaxNotesEn.map((s) => `- ${s}`).join('\n'));
    enParts.push(
      `\n**Line-by-Line Walkthrough**\n` +
        cd.lineByLineEn.map((l) => `- \`${l.lineRange}\`: ${l.explanation}`).join('\n')
    );
    enParts.push(
      `\n**Sample Input:** ${cd.sampleInput}\n**Sample Output:** ${cd.sampleOutput}\n**Complexity:** Time ${cd.timeComplexity} · Space ${cd.spaceComplexity}`
    );

    hiParts.push(
      `\n**Algorithm (${cd.language})**\n` +
        cd.algorithmStepsHinglish.map((s, idx) => `${idx + 1}. ${s}`).join('\n')
    );
    hiParts.push(
      `\n**Variables & Functions**\n` +
        cd.variablesAndFunctionsHinglish.map((v) => `- ${v}`).join('\n')
    );
    hiParts.push(
      `\n**Key Syntax Notes**\n` + cd.syntaxNotesHinglish.map((s) => `- ${s}`).join('\n')
    );
    hiParts.push(
      `\n**Line-by-Line Walkthrough**\n` +
        cd.lineByLineHinglish.map((l) => `- \`${l.lineRange}\`: ${l.explanation}`).join('\n')
    );
    hiParts.push(
      `\n**Sample Input:** ${cd.sampleInput}\n**Sample Output:** ${cd.sampleOutput}\n**Complexity:** Time ${cd.timeComplexity} · Space ${cd.spaceComplexity}`
    );
  } else {
    enParts.push(`\n**Final Answer:** ${card.correctSolution}`);
    hiParts.push(`\n**Final Answer:** ${card.correctSolution}`);
  }

  if (card.commonMistakesEn.length > 0) {
    enParts.push(`\n**Common Mistakes to Avoid**\n` + card.commonMistakesEn.map((m) => `- ${m}`).join('\n'));
    hiParts.push(
      `\n**Common Mistakes (Inse Bachein)**\n` + card.commonMistakesHinglish.map((m) => `- ${m}`).join('\n')
    );
  }

  return { en: enParts.join('\n'), hinglish: hiParts.join('\n') };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // --- AUTH ROUTES ---
  app.post('/api/auth/register', (req, res) => {
    try {
      const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const preferredLanguage: LanguageMode =
        req.body?.preferredLanguage === 'hinglish' ? 'hinglish' : 'en';

      if (!name || name.length > 80) {
        res.status(400).json({ error: 'Please enter your name (1–80 characters).' });
        return;
      }
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }
      if (password.length < 6 || password.length > 128) {
        res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
        return;
      }

      const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
      if (existing) {
        res.status(409).json({ error: 'An account with this email already exists.' });
        return;
      }

      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      const passwordHash = hashPassword(password);

      db.prepare(
        `INSERT INTO users (id, name, email, password_hash, preferred_language, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(id, name, email, passwordHash, preferredLanguage, now);

      recomputeUserProgress(id);
      const token = createAuthToken(id);

      res.status(201).json({
        token,
        user: { id, name, email, preferredLanguage, createdAt: now },
      });
    } catch (err) {
      res.status(500).json({ error: formatErrorMessage(err) });
    }
  });

  app.post('/api/auth/login', (req, res) => {
    try {
      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!email || !password) {
        res.status(400).json({ error: 'Email and password are required.' });
        return;
      }

      const row = db
        .prepare(
          'SELECT id, name, email, password_hash, preferred_language, created_at FROM users WHERE email = ?'
        )
        .get(email) as
        | {
            id: string;
            name: string;
            email: string;
            password_hash: string;
            preferred_language: string;
            created_at: string;
          }
        | undefined;

      if (!row || !verifyPassword(password, row.password_hash)) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }

      const token = createAuthToken(row.id);
      res.json({
        token,
        user: {
          id: row.id,
          name: row.name,
          email: row.email,
          preferredLanguage: row.preferred_language === 'hinglish' ? 'hinglish' : 'en',
          createdAt: row.created_at,
        },
      });
    } catch (err) {
      res.status(500).json({ error: formatErrorMessage(err) });
    }
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: req.user });
  });

  app.patch('/api/auth/preferences', requireAuth, (req: AuthenticatedRequest, res) => {
    const preferredLanguage: LanguageMode =
      req.body?.preferredLanguage === 'hinglish' ? 'hinglish' : 'en';
    db.prepare('UPDATE users SET preferred_language = ? WHERE id = ?').run(
      preferredLanguage,
      req.user!.id
    );
    res.json({ preferredLanguage });
  });

  // --- PROTECTED UPLOADS ---
  app.get('/api/uploads/:userId/:filename', requireAuth, (req: AuthenticatedRequest, res) => {
    const { userId, filename } = req.params;
    if (userId !== req.user!.id) {
      res.status(403).json({ error: 'Forbidden.' });
      return;
    }
    if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
      res.status(400).json({ error: 'Invalid filename.' });
      return;
    }
    const userDir = path.resolve(UPLOADS_DIR, userId);
    const resolved = path.resolve(userDir, filename);
    if (!resolved.startsWith(userDir + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }
    res.sendFile(resolved);
  });

  // --- DASHBOARD ---
  app.get('/api/dashboard', requireAuth, (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.user!.id;
      recomputeUserProgress(userId);

      const prog = db
        .prepare('SELECT * FROM learning_progress WHERE user_id = ?')
        .get(userId) as
        | {
            completed_sessions: number;
            understood_count: number;
            partial_count: number;
            needs_practice_count: number;
            streak_days: number;
            total_study_seconds: number;
          }
        | undefined;

      const allSessions = db
        .prepare(
          `SELECT id, subject, topic, problem, mode, session_status, current_turn, understanding_label,
                  next_step_en, next_step_hinglish, next_practice_prompt, created_at
           FROM learning_sessions
           WHERE user_id = ?
           ORDER BY created_at DESC`
        )
        .all(userId) as Array<{
        id: string;
        subject: string;
        topic: string;
        problem: string;
        mode: string;
        session_status: string;
        current_turn: number;
        understanding_label: string | null;
        next_step_en: string | null;
        next_step_hinglish: string | null;
        next_practice_prompt: string | null;
        created_at: string;
      }>;

      const uniqueTopics = new Set(allSessions.map((s) => `${s.subject}::${s.topic}`));
      const topicAgg = new Map<
        string,
        { topic: string; subject: string; attempts: number; needsPracticeCount: number }
      >();
      const dailyAgg = new Map<string, { date: string; sessions: number; understood: number }>();

      for (const s of allSessions) {
        const key = `${s.subject}::${s.topic}`;
        const existing = topicAgg.get(key) ?? {
          topic: s.topic,
          subject: s.subject,
          attempts: 0,
          needsPracticeCount: 0,
        };
        existing.attempts += 1;
        if (
          s.understanding_label === 'NEEDS_PRACTICE' ||
          s.understanding_label === 'PARTIALLY_UNDERSTOOD'
        ) {
          existing.needsPracticeCount += 1;
        }
        topicAgg.set(key, existing);

        const day = s.created_at.slice(0, 10);
        const dayEntry = dailyAgg.get(day) ?? { date: day, sessions: 0, understood: 0 };
        dayEntry.sessions += 1;
        if (s.understanding_label === 'UNDERSTOOD') dayEntry.understood += 1;
        dailyAgg.set(day, dayEntry);
      }

      const challengingTopics = Array.from(topicAgg.values())
        .filter((t) => t.needsPracticeCount > 0)
        .sort((a, b) => b.needsPracticeCount - a.needsPracticeCount || b.attempts - a.attempts)
        .slice(0, 5);

      const progressOverTime = Array.from(dailyAgg.values())
        .sort((a, b) => a.date.localeCompare(b.date))
        .slice(-14);

      const latestRec = allSessions.find((s) => s.next_step_en && s.next_practice_prompt);

      const payload: DashboardStats = {
        totalAttempted: allSessions.length,
        completedSessions: prog?.completed_sessions ?? 0,
        topicsPracticed: uniqueTopics.size,
        streakDays: prog?.streak_days ?? 0,
        totalStudySeconds: prog?.total_study_seconds ?? 0,
        understandingDistribution: {
          UNDERSTOOD: prog?.understood_count ?? 0,
          PARTIALLY_UNDERSTOOD: prog?.partial_count ?? 0,
          NEEDS_PRACTICE: prog?.needs_practice_count ?? 0,
        },
        challengingTopics,
        progressOverTime,
        recentSessions: allSessions.slice(0, 12).map((s) => ({
          id: s.id,
          subject: s.subject,
          topic: s.topic,
          problem: s.problem,
          mode: s.mode as SessionMode,
          sessionStatus: s.session_status as SessionStatus,
          currentTurn: s.current_turn,
          understandingLabel: s.understanding_label as UnderstandingLabel | null,
          createdAt: s.created_at,
        })),
        recommendedNextPractice: latestRec
          ? {
              titleEn: latestRec.next_step_en!,
              titleHinglish: latestRec.next_step_hinglish || latestRec.next_step_en!,
              prompt: latestRec.next_practice_prompt!,
              subject: latestRec.subject,
              topic: latestRec.topic,
            }
          : null,
      };

      res.json(payload);
    } catch (err) {
      res.status(500).json({ error: formatErrorMessage(err) });
    }
  });

  // --- SESSIONS ---
  app.get('/api/sessions', requireAuth, (req: AuthenticatedRequest, res) => {
    try {
      const rows = db
        .prepare(
          `SELECT * FROM learning_sessions WHERE user_id = ? ORDER BY created_at DESC LIMIT 50`
        )
        .all(req.user!.id) as unknown as SessionRow[];
      res.json({ sessions: rows.map(hydrateSession) });
    } catch (err) {
      res.status(500).json({ error: formatErrorMessage(err) });
    }
  });

  app.get('/api/sessions/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    try {
      const row = db
        .prepare('SELECT * FROM learning_sessions WHERE id = ? AND user_id = ?')
        .get(req.params.id, req.user!.id) as unknown as SessionRow | undefined;
      if (!row) {
        res.status(404).json({ error: 'Learning session not found.' });
        return;
      }
      res.json({ session: hydrateSession(row) });
    } catch (err) {
      res.status(500).json({ error: formatErrorMessage(err) });
    }
  });

  app.post('/api/sessions', requireAuth, upload.single('file'), async (req: AuthenticatedRequest, res) => {
    try {
      const textQuestion = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
      const mode: SessionMode =
        req.body?.mode === 'coding' || req.body?.mode === 'study' ? req.body.mode : 'general';
      const preferredSubject =
        typeof req.body?.subject === 'string' ? req.body.subject.trim() : '';
      const file = req.file;

      if (!textQuestion && !file) {
        res.status(400).json({ error: 'Please enter a question or upload an image/PDF.' });
        return;
      }
      if (textQuestion.length > 25000) {
        res.status(400).json({ error: 'Question is too long (max 25,000 characters).' });
        return;
      }

      let filePart: { mimeType: string; data: string } | null = null;
      let attachmentName: string | null = null;
      let attachmentMime: string | null = null;
      let attachmentRelPath: string | null = null;
      let sourceType: LearningSession['sourceType'] =
        req.body?.sourceType === 'voice' ? 'voice' : 'text';

      if (file) {
        const ext = ALLOWED_UPLOAD_MIMES[file.mimetype];
        if (!ext) {
          res
            .status(400)
            .json({ error: 'Unsupported file type. Upload JPG, JPEG, PNG, WEBP, or PDF.' });
          return;
        }
        const userDir = path.resolve(UPLOADS_DIR, req.user!.id);
        if (!fs.existsSync(userDir)) {
          fs.mkdirSync(userDir, { recursive: true });
        }
        const safeFilename = `${crypto.randomUUID()}.${ext}`;
        const destPath = path.resolve(userDir, safeFilename);
        if (!destPath.startsWith(userDir + path.sep)) {
          res.status(400).json({ error: 'Invalid upload path.' });
          return;
        }
        fs.writeFileSync(destPath, file.buffer);
        attachmentName = file.originalname.slice(0, 120);
        attachmentMime = file.mimetype;
        attachmentRelPath = `${req.user!.id}/${safeFilename}`;
        sourceType = ext === 'pdf' ? 'pdf' : 'image';
        filePart = {
          mimeType: file.mimetype === 'image/jpg' ? 'image/jpeg' : file.mimetype,
          data: file.buffer.toString('base64'),
        };
      }

      const analyzed = await analyzeAndCreateConceptCard({
        textQuestion,
        preferredSubject,
        filePart,
      });

      if (analyzed.isOutOfScope) {
        res.status(400).json({
          error:
            analyzed.clarificationEn ||
            'This prompt appears outside academic, coding, or study topics. Please submit a programming, CS, math, science, or study question.',
        });
        return;
      }

      const sessionId = crypto.randomUUID();
      const now = new Date().toISOString();
      const card = analyzed.conceptCard;

      db.prepare(
        `INSERT INTO learning_sessions (
          id, user_id, mode, subject, topic, programming_language, problem,
          source_type, attachment_name, attachment_mime, attachment_path,
          concept_card_json, current_turn, hints_used, clarification_used,
          session_status, solution_revealed, study_seconds, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, 'ready', 0, 0, ?, ?)`
      ).run(
        sessionId,
        req.user!.id,
        mode,
        card.subject,
        card.topic,
        card.programmingLanguage ?? null,
        card.problemStatement,
        sourceType,
        attachmentName,
        attachmentMime,
        attachmentRelPath,
        JSON.stringify(card),
        now,
        now
      );

      insertMessage({
        sessionId,
        role: 'tutor',
        kind: 'overview',
        contentEn: analyzed.problemOverviewEn,
        contentHinglish: analyzed.problemOverviewHinglish,
      });

      if (analyzed.isUnclear && analyzed.clarificationEn) {
        db.prepare('UPDATE learning_sessions SET clarification_used = 1 WHERE id = ?').run(sessionId);
        insertMessage({
          sessionId,
          role: 'tutor',
          kind: 'clarification',
          contentEn: analyzed.clarificationEn,
          contentHinglish: analyzed.clarificationHinglish,
        });
      }

      recomputeUserProgress(req.user!.id);
      const row = db
        .prepare('SELECT * FROM learning_sessions WHERE id = ?')
        .get(sessionId) as unknown as SessionRow;

      res.status(201).json({ session: hydrateSession(row) });
    } catch (err) {
      res.status(500).json({ error: formatErrorMessage(err) });
    }
  });

  app.post('/api/sessions/:id/start', requireAuth, (req: AuthenticatedRequest, res) => {
    try {
      const row = db
        .prepare('SELECT * FROM learning_sessions WHERE id = ? AND user_id = ?')
        .get(req.params.id, req.user!.id) as unknown as SessionRow | undefined;

      if (!row) {
        res.status(404).json({ error: 'Learning session not found.' });
        return;
      }
      if (row.session_status !== 'ready') {
        res.json({ session: hydrateSession(row) });
        return;
      }

      const now = new Date().toISOString();
      db.prepare('UPDATE learning_sessions SET session_status = ?, updated_at = ? WHERE id = ?').run(
        'in_progress',
        now,
        row.id
      );

      const isCoding = Boolean(row.programming_language);
      insertMessage({
        sessionId: row.id,
        role: 'tutor',
        kind: 'prompt_attempt',
        contentEn: isCoding
          ? `Before writing full code, explain your approach or share your initial ${row.programming_language} attempt in the editor. What step should happen first?`
          : 'Walk me through your initial reasoning or first attempt. What do you understand about how to approach this problem?',
        contentHinglish: isCoding
          ? `Poora code likhne se pehle apna approach samjhao ya editor mein apna pehla ${row.programming_language} attempt likho. Sabse pehla step kya hona chahiye?`
          : 'Apna pehla approach ya reasoning share karo. Is problem ko solve karne ke liye tumhare hisaab se pehla step kya hona chahiye?',
      });

      const updated = db
        .prepare('SELECT * FROM learning_sessions WHERE id = ?')
        .get(row.id) as unknown as SessionRow;
      res.json({ session: hydrateSession(updated) });
    } catch (err) {
      res.status(500).json({ error: formatErrorMessage(err) });
    }
  });

  app.post('/api/sessions/:id/respond', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const row = db
        .prepare('SELECT * FROM learning_sessions WHERE id = ? AND user_id = ?')
        .get(req.params.id, req.user!.id) as unknown as SessionRow | undefined;

      if (!row) {
        res.status(404).json({ error: 'Learning session not found.' });
        return;
      }
      if (row.session_status === 'completed') {
        res.status(400).json({ error: 'This session is already completed. Start a fresh run.' });
        return;
      }
      if (row.current_turn >= MAX_LEARNER_TURNS) {
        res.status(400).json({
          error: `Maximum ${MAX_LEARNER_TURNS} learner turns reached for this run.`,
        });
        return;
      }

      const studentText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      const studentCode =
        typeof req.body?.code === 'string' && req.body.code.trim().length > 0
          ? req.body.code
          : null;

      if (!studentText && !studentCode) {
        res.status(400).json({ error: 'Please write an explanation or submit code before sending.' });
        return;
      }
      if (studentText.length > 15000 || (studentCode && studentCode.length > 20000)) {
        res.status(400).json({ error: 'Response exceeds character limit.' });
        return;
      }

      // Auto-transition ready -> in_progress if student submits directly
      if (row.session_status === 'ready') {
        db.prepare('UPDATE learning_sessions SET session_status = ? WHERE id = ?').run(
          'in_progress',
          row.id
        );
      }

      const fullCard = JSON.parse(row.concept_card_json) as ConceptCardFull;
      const existingMsgs = db
        .prepare(
          'SELECT role, kind, content_en FROM session_messages WHERE session_id = ? ORDER BY created_at ASC'
        )
        .all(row.id) as Array<{ role: string; kind: string; content_en: string }>;

      const nextTurnNumber = row.current_turn + 1;

      const evalResult = await evaluateAttemptSocratic({
        conceptCard: fullCard,
        history: existingMsgs.map((m) => ({
          role: m.role,
          kind: m.kind,
          contentEn: m.content_en,
        })),
        nextTurnNumber,
        hintsUsed: row.hints_used,
        clarificationUsed: row.clarification_used,
        studentText,
        studentCode,
      });

      // Record student message
      insertMessage({
        sessionId: row.id,
        role: 'student',
        kind: 'attempt',
        contentEn: studentText || 'Submitted code attempt.',
        contentHinglish: studentText || 'Code attempt submit kiya.',
        codeSnippet: studentCode,
      });

      const now = new Date().toISOString();

      // Neutral clarification path (max 1 per run, does not consume learner turn)
      if (evalResult.needsClarification && row.clarification_used === 0) {
        db.prepare(
          `INSERT INTO learner_responses (
            id, session_id, turn_number, response_text, code_submission, evaluation, feedback_en, feedback_hinglish, created_at
          ) VALUES (?, ?, ?, ?, ?, 'clarification', ?, ?, ?)`
        ).run(
          crypto.randomUUID(),
          row.id,
          row.current_turn,
          studentText,
          studentCode,
          evalResult.feedbackSummaryEn,
          evalResult.feedbackSummaryHinglish,
          now
        );

        db.prepare(
          'UPDATE learning_sessions SET clarification_used = 1, updated_at = ? WHERE id = ?'
        ).run(now, row.id);

        insertMessage({
          sessionId: row.id,
          role: 'tutor',
          kind: 'clarification',
          contentEn: evalResult.tutorReplyEn,
          contentHinglish: evalResult.tutorReplyHinglish,
        });

        const updated = db
          .prepare('SELECT * FROM learning_sessions WHERE id = ?')
          .get(row.id) as unknown as SessionRow;
        res.json({ session: hydrateSession(updated) });
        return;
      }

      // Standard learner turn (1..3)
      db.prepare(
        `INSERT INTO learner_responses (
          id, session_id, turn_number, response_text, code_submission, evaluation, feedback_en, feedback_hinglish, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        crypto.randomUUID(),
        row.id,
        nextTurnNumber,
        studentText,
        studentCode,
        evalResult.evaluation,
        evalResult.feedbackSummaryEn,
        evalResult.feedbackSummaryHinglish,
        now
      );

      const solvedCorrectly =
        evalResult.evaluation === 'correct' && evalResult.showsGenuineUnderstanding;

      if (solvedCorrectly || nextTurnNumber >= MAX_LEARNER_TURNS) {
        const allResponses = db
          .prepare(
            `SELECT turn_number, response_text, code_submission, evaluation
             FROM learner_responses
             WHERE session_id = ? AND evaluation != 'clarification'
             ORDER BY turn_number ASC`
          )
          .all(row.id) as Array<{
          turn_number: number;
          response_text: string;
          code_submission: string | null;
          evaluation: string;
        }>;

        if (!solvedCorrectly) {
          insertMessage({
            sessionId: row.id,
            role: 'tutor',
            kind: 'notice',
            contentEn:
              evalResult.tutorReplyEn ||
              `You have completed all ${MAX_LEARNER_TURNS} attempts. Let us walk through the complete solution step by step.`,
            contentHinglish:
              evalResult.tutorReplyHinglish ||
              `Aapne apne ${MAX_LEARNER_TURNS} attempts poore kar liye hain. Chalo ab poora solution step by step samajhte hain.`,
          });
        } else {
          insertMessage({
            sessionId: row.id,
            role: 'tutor',
            kind: 'notice',
            contentEn: evalResult.tutorReplyEn,
            contentHinglish: evalResult.tutorReplyHinglish,
          });
        }

        const finalEval = await evaluateFinalUnderstandingAndRecommendation({
          conceptCard: fullCard,
          learnerResponses: allResponses.map((r) => ({
            turnNumber: r.turn_number,
            responseText: r.response_text,
            codeSubmission: r.code_submission,
            evaluation: r.evaluation,
          })),
          wasManualReveal: false,
        });

        const solMsg = buildSolutionMessageText(fullCard);
        insertMessage({
          sessionId: row.id,
          role: 'tutor',
          kind: 'solution',
          contentEn: solMsg.en,
          contentHinglish: solMsg.hinglish,
          codeSnippet: fullCard.codingDetails?.completeCode ?? null,
        });

        insertMessage({
          sessionId: row.id,
          role: 'tutor',
          kind: 'assessment',
          contentEn: finalEval.assessmentExplanationEn,
          contentHinglish: finalEval.assessmentExplanationHinglish,
        });

        db.prepare(
          `UPDATE learning_sessions SET
            current_turn = ?,
            session_status = 'completed',
            solution_revealed = 1,
            understanding_label = ?,
            assessment_explanation_en = ?,
            assessment_explanation_hinglish = ?,
            next_step_en = ?,
            next_step_hinglish = ?,
            next_practice_prompt = ?,
            updated_at = ?
          WHERE id = ?`
        ).run(
          nextTurnNumber,
          finalEval.understandingLabel,
          finalEval.assessmentExplanationEn,
          finalEval.assessmentExplanationHinglish,
          finalEval.nextStepEn,
          finalEval.nextStepHinglish,
          finalEval.nextPracticePrompt,
          new Date().toISOString(),
          row.id
        );
      } else {
        // Turn 1 -> Hint 1; Turn 2 -> Hint 2; Turns 3..(MAX_LEARNER_TURNS-1) -> guided Socratic coaching
        const isNewHint = row.hints_used < 2;
        const nextHintsUsed = isNewHint ? row.hints_used + 1 : 2;
        const msgKind: SessionMessage['kind'] = isNewHint
          ? nextHintsUsed === 1
            ? 'hint1'
            : 'hint2'
          : 'notice';

        insertMessage({
          sessionId: row.id,
          role: 'tutor',
          kind: msgKind,
          contentEn: evalResult.tutorReplyEn,
          contentHinglish: evalResult.tutorReplyHinglish,
        });

        db.prepare(
          `UPDATE learning_sessions SET
            current_turn = ?,
            hints_used = ?,
            updated_at = ?
          WHERE id = ?`
        ).run(nextTurnNumber, nextHintsUsed, new Date().toISOString(), row.id);
      }

      recomputeUserProgress(req.user!.id);
      const updated = db
        .prepare('SELECT * FROM learning_sessions WHERE id = ?')
        .get(row.id) as unknown as SessionRow;
      res.json({ session: hydrateSession(updated) });
    } catch (err) {
      res.status(500).json({ error: formatErrorMessage(err) });
    }
  });

  app.post('/api/sessions/:id/reveal', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const row = db
        .prepare('SELECT * FROM learning_sessions WHERE id = ? AND user_id = ?')
        .get(req.params.id, req.user!.id) as unknown as SessionRow | undefined;

      if (!row) {
        res.status(404).json({ error: 'Learning session not found.' });
        return;
      }
      if (row.solution_revealed === 1 && row.session_status === 'completed') {
        res.json({ session: hydrateSession(row) });
        return;
      }

      const fullCard = JSON.parse(row.concept_card_json) as ConceptCardFull;
      const allResponses = db
        .prepare(
          `SELECT turn_number, response_text, code_submission, evaluation
           FROM learner_responses
           WHERE session_id = ? AND evaluation != 'clarification'
           ORDER BY turn_number ASC`
        )
        .all(row.id) as Array<{
        turn_number: number;
        response_text: string;
        code_submission: string | null;
        evaluation: string;
      }>;

      const finalEval = await evaluateFinalUnderstandingAndRecommendation({
        conceptCard: fullCard,
        learnerResponses: allResponses.map((r) => ({
          turnNumber: r.turn_number,
          responseText: r.response_text,
          codeSubmission: r.code_submission,
          evaluation: r.evaluation,
        })),
        wasManualReveal: true,
      });

      const solMsg = buildSolutionMessageText(fullCard);
      insertMessage({
        sessionId: row.id,
        role: 'tutor',
        kind: 'solution',
        contentEn: solMsg.en,
        contentHinglish: solMsg.hinglish,
        codeSnippet: fullCard.codingDetails?.completeCode ?? null,
      });

      insertMessage({
        sessionId: row.id,
        role: 'tutor',
        kind: 'assessment',
        contentEn: finalEval.assessmentExplanationEn,
        contentHinglish: finalEval.assessmentExplanationHinglish,
      });

      db.prepare(
        `UPDATE learning_sessions SET
          session_status = 'completed',
          solution_revealed = 1,
          understanding_label = ?,
          assessment_explanation_en = ?,
          assessment_explanation_hinglish = ?,
          next_step_en = ?,
          next_step_hinglish = ?,
          next_practice_prompt = ?,
          updated_at = ?
        WHERE id = ?`
      ).run(
        finalEval.understandingLabel,
        finalEval.assessmentExplanationEn,
        finalEval.assessmentExplanationHinglish,
        finalEval.nextStepEn,
        finalEval.nextStepHinglish,
        finalEval.nextPracticePrompt,
        new Date().toISOString(),
        row.id
      );

      recomputeUserProgress(req.user!.id);
      const updated = db
        .prepare('SELECT * FROM learning_sessions WHERE id = ?')
        .get(row.id) as unknown as SessionRow;
      res.json({ session: hydrateSession(updated) });
    } catch (err) {
      res.status(500).json({ error: formatErrorMessage(err) });
    }
  });

  app.post('/api/sessions/:id/visual', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const row = db
        .prepare('SELECT * FROM learning_sessions WHERE id = ? AND user_id = ?')
        .get(req.params.id, req.user!.id) as unknown as SessionRow | undefined;

      if (!row) {
        res.status(404).json({ error: 'Learning session not found.' });
        return;
      }

      const fullCard = JSON.parse(row.concept_card_json) as ConceptCardFull;
      const visual = await generateVisualFromConceptCard({
        conceptCard: fullCard,
        solutionRevealed: row.solution_revealed === 1,
      });

      insertMessage({
        sessionId: row.id,
        role: 'tutor',
        kind: 'visual',
        contentEn: `${visual.titleEn}: ${visual.summaryEn}`,
        contentHinglish: `${visual.titleHinglish}: ${visual.summaryHinglish}`,
        visualData: visual,
      });

      const updated = db
        .prepare('SELECT * FROM learning_sessions WHERE id = ?')
        .get(row.id) as unknown as SessionRow;
      res.json({ session: hydrateSession(updated), visual });
    } catch (err) {
      res.status(500).json({ error: formatErrorMessage(err) });
    }
  });

  app.post('/api/sessions/:id/study-time', requireAuth, (req: AuthenticatedRequest, res) => {
    const rawDelta = Number(req.body?.seconds);
    const delta = Number.isFinite(rawDelta) ? Math.min(120, Math.max(1, Math.round(rawDelta))) : 0;
    if (delta <= 0) {
      res.status(400).json({ error: 'Invalid duration.' });
      return;
    }
    const result = db
      .prepare(
        'UPDATE learning_sessions SET study_seconds = study_seconds + ? WHERE id = ? AND user_id = ?'
      )
      .run(delta, req.params.id, req.user!.id);

    if (result.changes === 0) {
      res.status(404).json({ error: 'Session not found.' });
      return;
    }
    recomputeUserProgress(req.user!.id);
    res.json({ ok: true });
  });

  // --- SAFE CODE SANDBOX & FORMAT/TRACE ---
  app.post('/api/code/run', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const language = typeof req.body?.language === 'string' ? req.body.language.trim() : 'JavaScript';
      const code = typeof req.body?.code === 'string' ? req.body.code : '';
      const sampleInput = typeof req.body?.sampleInput === 'string' ? req.body.sampleInput : '';
      const action = req.body?.action === 'format' ? 'format' : 'run';

      if (!code.trim()) {
        res.status(400).json({ error: 'Code editor is empty.' });
        return;
      }
      if (code.length > 20000) {
        res.status(400).json({ error: 'Code exceeds 20,000 character limit.' });
        return;
      }

      if (action === 'run' && (language === 'JavaScript' || language === 'JS')) {
        const result = await runJavaScriptInSandbox(code);
        res.json({
          runtimeType: 'sandbox',
          stdout: result.stdout,
          returnValue: result.returnValue,
          error: result.error,
          executionMs: result.executionMs,
        });
        return;
      }

      // Safe AI static tracer & formatter (never executes untrusted binaries on host server)
      const traced = await dryRunCodeSimulation({ language, code, sampleInput });
      res.json({
        runtimeType: action === 'format' ? 'formatted' : 'simulated-trace',
        stdout: traced.stdout,
        returnValue: null,
        error: traced.error,
        formattedCode: traced.formattedCode,
        executionMs: 0,
      });
    } catch (err) {
      res.status(500).json({ error: formatErrorMessage(err) });
    }
  });

  // --- AUDIO LEARNING (TTS & STT) ---
  app.post('/api/ai/tts', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      const language: LanguageMode = req.body?.language === 'hinglish' ? 'hinglish' : 'en';
      if (!text) {
        res.status(400).json({ error: 'Text is required for speech synthesis.' });
        return;
      }
      const audioBase64 = await synthesizeSpeechTTS({ text, language });
      res.json({ audioBase64, mimeType: 'audio/wav' });
    } catch (err) {
      res.status(500).json({ error: formatErrorMessage(err) });
    }
  });

  app.post(
    '/api/ai/transcribe',
    requireAuth,
    audioUpload.single('audio'),
    async (req: AuthenticatedRequest, res) => {
      try {
        if (!req.file) {
          res.status(400).json({ error: 'Audio recording is required.' });
          return;
        }
        const transcript = await transcribeAudioBuffer({
          base64Audio: req.file.buffer.toString('base64'),
          mimeType: req.file.mimetype || 'audio/webm',
        });
        res.json({ transcript });
      } catch (err) {
        res.status(500).json({ error: formatErrorMessage(err) });
      }
    }
  );

  // Vite middleware in development, static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ThinkCode AI server listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
