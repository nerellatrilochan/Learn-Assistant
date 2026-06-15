import { Router, type IRouter, type Response } from "express";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import {
  db,
  studySessionsTable,
  messagesTable,
  resourcesTable,
  comprehensionQuestionsTable,
  type StudySession,
} from "@workspace/db";
import { requireAuth, type AuthedRequest } from "../middlewares/requireAuth";
import { serializeDetail, serializeSession } from "../services/serialize";
import { generateFlashcardsForSession } from "../services/flashcards";
import {
  decideIntake,
  curateResources,
  interpretResourceStage,
  generateQuestion,
  evaluateAnswer,
  type ChatTurn,
  type StudyContext,
} from "../services/studyAssistant";
import { logger } from "../lib/logger";

const router: IRouter = Router();

const MAX_QUESTIONS = 3;
const DURATION_CAP_SECONDS = 7200;

function contextOf(session: StudySession): StudyContext {
  return {
    studentClass: session.studentClass,
    board: session.board,
    subject: session.subject,
    topic: session.topic,
  };
}

async function fetchOwnedSession(
  id: number,
  userId: string,
): Promise<StudySession | null> {
  const [session] = await db
    .select()
    .from(studySessionsTable)
    .where(
      and(eq(studySessionsTable.id, id), eq(studySessionsTable.userId, userId)),
    );
  return session ?? null;
}

async function fetchDetailParts(sessionId: number) {
  const [session] = await db
    .select()
    .from(studySessionsTable)
    .where(eq(studySessionsTable.id, sessionId));
  const messages = await db
    .select()
    .from(messagesTable)
    .where(eq(messagesTable.sessionId, sessionId))
    .orderBy(asc(messagesTable.id));
  const resources = await db
    .select()
    .from(resourcesTable)
    .where(eq(resourcesTable.sessionId, sessionId))
    .orderBy(asc(resourcesTable.position));
  const questions = await db
    .select()
    .from(comprehensionQuestionsTable)
    .where(eq(comprehensionQuestionsTable.sessionId, sessionId))
    .orderBy(asc(comprehensionQuestionsTable.position));
  return { session, messages, resources, questions };
}

async function respondWithDetail(
  res: Response,
  sessionId: number,
  status = 200,
) {
  const { session, messages, resources, questions } =
    await fetchDetailParts(sessionId);
  res
    .status(status)
    .json(serializeDetail(session, messages, resources, questions));
}

async function addMessage(
  sessionId: number,
  role: "user" | "assistant",
  content: string,
) {
  await db.insert(messagesTable).values({ sessionId, role, content });
}

// GET /sessions
router.get("/sessions", requireAuth, async (req, res) => {
  const userId = (req as AuthedRequest).userId;
  const sessions = await db
    .select()
    .from(studySessionsTable)
    .where(eq(studySessionsTable.userId, userId))
    .orderBy(desc(studySessionsTable.lastActivityAt));

  if (sessions.length === 0) {
    return res.json([]);
  }

  const ids = sessions.map((s) => s.id);
  const resources = await db
    .select()
    .from(resourcesTable)
    .where(inArray(resourcesTable.sessionId, ids));
  const questions = await db
    .select()
    .from(comprehensionQuestionsTable)
    .where(inArray(comprehensionQuestionsTable.sessionId, ids));

  const payload = sessions.map((s) =>
    serializeSession(
      s,
      resources.filter((r) => r.sessionId === s.id),
      questions.filter((q) => q.sessionId === s.id),
    ),
  );
  return res.json(payload);
});

// POST /sessions
router.post("/sessions", requireAuth, async (req, res) => {
  const userId = (req as AuthedRequest).userId;
  const [session] = await db
    .insert(studySessionsTable)
    .values({ userId })
    .returning();

  await addMessage(
    session.id,
    "assistant",
    "Hi! I'm your study assistant. Tell me what you'd like to learn today \u2014 your class, subject, and the specific topic \u2014 and I'll find you some great resources and check your understanding along the way.",
  );

  await respondWithDetail(res, session.id, 201);
});

// GET /sessions/:id
router.get("/sessions/:id", requireAuth, async (req, res) => {
  const userId = (req as AuthedRequest).userId;
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    return res.status(404).json({ error: "Session not found" });
  }
  const session = await fetchOwnedSession(id, userId);
  if (!session) {
    return res.status(404).json({ error: "Session not found" });
  }
  return respondWithDetail(res, id, 200);
});

// DELETE /sessions/:id
router.delete("/sessions/:id", requireAuth, async (req, res) => {
  const userId = (req as AuthedRequest).userId;
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    return res.status(404).json({ error: "Session not found" });
  }
  const session = await fetchOwnedSession(id, userId);
  if (!session) {
    return res.status(404).json({ error: "Session not found" });
  }
  await db.delete(studySessionsTable).where(eq(studySessionsTable.id, id));
  return res.status(204).send();
});

// POST /sessions/:id/messages
router.post("/sessions/:id/messages", requireAuth, async (req, res) => {
  const userId = (req as AuthedRequest).userId;
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    return res.status(404).json({ error: "Session not found" });
  }

  const content =
    typeof req.body?.content === "string" ? req.body.content.trim() : "";
  if (!content) {
    return res.status(400).json({ error: "Message content is required" });
  }

  const session = await fetchOwnedSession(id, userId);
  if (!session) {
    return res.status(404).json({ error: "Session not found" });
  }

  // Always record the user's message first.
  await addMessage(id, "user", content);

  const elapsed = Math.floor(
    (Date.now() - session.startedAt.getTime()) / 1000,
  );
  const durationSeconds = Math.min(elapsed, DURATION_CAP_SECONDS);

  // Session already finished.
  if (session.status === "completed" || session.phase === "complete") {
    await addMessage(
      id,
      "assistant",
      "This session is all wrapped up. Head back to your dashboard to start a new topic whenever you're ready.",
    );
    await db
      .update(studySessionsTable)
      .set({ lastActivityAt: new Date(), updatedAt: new Date() })
      .where(eq(studySessionsTable.id, id));
    return respondWithDetail(res, id, 200);
  }

  // Hard time cap reached: end the session.
  if (elapsed >= DURATION_CAP_SECONDS) {
    await addMessage(
      id,
      "assistant",
      "We've reached the time limit for this study session. Great effort today \u2014 you can start a fresh session from your dashboard to keep going.",
    );
    await db
      .update(studySessionsTable)
      .set({
        status: "completed",
        phase: "complete",
        endedAt: new Date(),
        durationCapped: true,
        durationSeconds,
        lastActivityAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(studySessionsTable.id, id));
    // Completion point (time cap): generate flashcards in the background so the
    // failure can never roll back or block the completed session.
    void generateFlashcardsForSession(id);
    return respondWithDetail(res, id, 200);
  }

  // Build conversation history (includes the message we just stored).
  const messages = await db
    .select()
    .from(messagesTable)
    .where(eq(messagesTable.sessionId, id))
    .orderBy(asc(messagesTable.id));
  const history: ChatTurn[] = messages.map((m) => ({
    role: m.role === "assistant" ? "assistant" : "user",
    content: m.content,
  }));

  try {
    if (session.phase === "intake") {
      await handleIntake(id, session, history);
    } else if (session.phase === "resources") {
      await handleResources(id, session, history, content);
    } else if (session.phase === "comprehension") {
      await handleComprehension(id, session, history, content);
    } else {
      await addMessage(
        id,
        "assistant",
        "Let's keep going \u2014 tell me a bit more.",
      );
    }
  } catch (err) {
    logger.error({ err, sessionId: id }, "study assistant AI step failed");
    // The AI must never fail silently: persist a conversational fallback that
    // explains what happened and what to do next, then return the updated thread.
    await addMessage(
      id,
      "assistant",
      "Sorry \u2014 I had trouble putting that together just now. This is usually temporary. Could you send your last message again, or rephrase it a little? I'm still here and ready to help.",
    );
    await db
      .update(studySessionsTable)
      .set({
        durationSeconds,
        lastActivityAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(studySessionsTable.id, id));
    return respondWithDetail(res, id, 200);
  }

  await db
    .update(studySessionsTable)
    .set({
      durationSeconds,
      lastActivityAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(studySessionsTable.id, id));

  await respondWithDetail(res, id, 200);
});

async function handleIntake(
  sessionId: number,
  session: StudySession,
  history: ChatTurn[],
) {
  const result = await decideIntake(history);

  await db
    .update(studySessionsTable)
    .set({
      studentClass: result.studentClass ?? session.studentClass,
      subject: result.subject ?? session.subject,
      board: result.board ?? session.board,
      topic: result.topic ?? session.topic,
      updatedAt: new Date(),
    })
    .where(eq(studySessionsTable.id, sessionId));

  const ctx: StudyContext = {
    studentClass: result.studentClass ?? session.studentClass,
    subject: result.subject ?? session.subject,
    board: result.board ?? session.board,
    topic: result.topic ?? session.topic,
  };

  // Hard server-side invariant: never produce resources until class + subject +
  // topic are all actually present, regardless of what the model sets `ready` to.
  const hasRequiredContext = Boolean(
    ctx.studentClass?.trim() && ctx.subject?.trim() && ctx.topic?.trim(),
  );

  if (!result.ready || !hasRequiredContext) {
    // If the model wrongly signalled readiness without the required context, its
    // reply may promise resources we won't deliver yet — ask for what's missing.
    let reply = result.reply;
    if (result.ready && !hasRequiredContext) {
      const missing = [
        !ctx.studentClass?.trim() ? "which class you're in" : null,
        !ctx.subject?.trim() ? "the subject" : null,
        !ctx.topic?.trim() ? "the specific topic" : null,
      ].filter(Boolean);
      reply = `Before I pull together resources, could you tell me ${missing.join(
        " and ",
      )}?`;
    }
    await addMessage(sessionId, "assistant", reply);
    return;
  }

  // Curate before committing the phase change so a failure leaves us in intake.
  const curated = await curateResources(ctx);

  await addMessage(sessionId, "assistant", result.reply);

  await db.insert(resourcesTable).values(
    curated.map((r, index) => ({
      sessionId,
      title: r.title,
      description: r.description,
      url: r.url,
      position: index,
    })),
  );

  await addMessage(
    sessionId,
    "assistant",
    'I\u2019ve put together a few resources for you below. Work through them at your own pace, and tell me when you\u2019ve finished one \u2014 or just say "quiz me" whenever you\u2019re ready to check your understanding.',
  );

  await db
    .update(studySessionsTable)
    .set({
      phase: "resources",
      title: ctx.topic ?? ctx.subject ?? "Study session",
      updatedAt: new Date(),
    })
    .where(eq(studySessionsTable.id, sessionId));
}

async function startComprehension(
  sessionId: number,
  ctx: StudyContext,
  prefix: string,
) {
  const question = await generateQuestion(ctx, []);
  await db
    .insert(comprehensionQuestionsTable)
    .values({ sessionId, question, position: 0 });
  await addMessage(sessionId, "assistant", `${prefix}\n\n${question}`);
  await db
    .update(studySessionsTable)
    .set({ phase: "comprehension", updatedAt: new Date() })
    .where(eq(studySessionsTable.id, sessionId));
}

async function handleResources(
  sessionId: number,
  session: StudySession,
  history: ChatTurn[],
  content: string,
) {
  const ctx = contextOf(session);
  const resources = await db
    .select()
    .from(resourcesTable)
    .where(eq(resourcesTable.sessionId, sessionId))
    .orderBy(asc(resourcesTable.position));

  // If the message explicitly names a not-yet-done resource (e.g. the inline
  // "Mark done" button sends the resource title), target that specific one.
  // Otherwise fall back to the next not-done resource in order.
  const contentLower = content.toLowerCase();
  const matched = resources.find(
    (r) => !r.done && r.title && contentLower.includes(r.title.toLowerCase()),
  );
  const current = matched ?? resources.find((r) => !r.done) ?? null;
  const interp = await interpretResourceStage(
    history,
    resources.map((r) => ({ title: r.title, done: r.done })),
    current?.title ?? null,
  );

  if (interp.intent === "completed_current") {
    if (current) {
      await db
        .update(resourcesTable)
        .set({ done: true, completedAt: new Date() })
        .where(eq(resourcesTable.id, current.id));
    }
    const next = resources.find((r) => !r.done && r.id !== current?.id) ?? null;
    if (next) {
      await addMessage(
        sessionId,
        "assistant",
        `Nice work! Next up: "${next.title}". ${next.description} Let me know when you\u2019re done, or say "quiz me" anytime.`,
      );
    } else {
      await startComprehension(
        sessionId,
        ctx,
        "Great \u2014 you\u2019ve worked through all the resources! Let\u2019s check your understanding with a few quick questions.",
      );
    }
    return;
  }

  if (interp.intent === "start_questions") {
    const anyDone = resources.some((r) => r.done);
    if (!anyDone) {
      const first = resources[0];
      await addMessage(
        sessionId,
        "assistant",
        `Let\u2019s go through at least the first resource before we test your understanding. Take a look at "${first?.title ?? "the first resource"}" and tell me when you\u2019re ready.`,
      );
      return;
    }
    await startComprehension(
      sessionId,
      ctx,
      "Sure \u2014 let\u2019s check your understanding.",
    );
    return;
  }

  await addMessage(sessionId, "assistant", interp.reply);
}

async function handleComprehension(
  sessionId: number,
  session: StudySession,
  _history: ChatTurn[],
  content: string,
) {
  const ctx = contextOf(session);
  const questions = await db
    .select()
    .from(comprehensionQuestionsTable)
    .where(eq(comprehensionQuestionsTable.sessionId, sessionId))
    .orderBy(asc(comprehensionQuestionsTable.position));

  const pending = questions.find((q) => q.userAnswer === null);

  if (!pending) {
    // No outstanding question; treat the message as a request for another.
    const answeredCount = questions.filter((q) => q.userAnswer !== null).length;
    if (answeredCount >= MAX_QUESTIONS) {
      await finishSession(sessionId);
      await addMessage(
        sessionId,
        "assistant",
        "We've already wrapped up this session. Start a new one from your dashboard to keep learning!",
      );
      return;
    }
    const question = await generateQuestion(
      ctx,
      questions.map((q) => q.question),
    );
    await db
      .insert(comprehensionQuestionsTable)
      .values({ sessionId, question, position: questions.length });
    await addMessage(sessionId, "assistant", question);
    return;
  }

  const evaluation = await evaluateAnswer(ctx, pending.question, content);
  await db
    .update(comprehensionQuestionsTable)
    .set({
      userAnswer: content,
      correct: evaluation.correct,
      feedback: evaluation.feedback,
      answeredAt: new Date(),
    })
    .where(eq(comprehensionQuestionsTable.id, pending.id));

  const answeredCount =
    questions.filter((q) => q.userAnswer !== null).length + 1;

  if (answeredCount >= MAX_QUESTIONS) {
    await addMessage(
      sessionId,
      "assistant",
      `${evaluation.feedback}\n\nThat wraps up our check-in for "${ctx.topic ?? "this topic"}". Great effort today \u2014 you can revisit your resources anytime or start a new topic from your dashboard.`,
    );
    await finishSession(sessionId);
    return;
  }

  const nextQuestion = await generateQuestion(
    ctx,
    questions.map((q) => q.question),
  );
  await db
    .insert(comprehensionQuestionsTable)
    .values({ sessionId, question: nextQuestion, position: questions.length });
  await addMessage(
    sessionId,
    "assistant",
    `${evaluation.feedback}\n\nNext question:\n${nextQuestion}`,
  );
}

async function finishSession(sessionId: number) {
  await db
    .update(studySessionsTable)
    .set({
      status: "completed",
      phase: "complete",
      endedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(studySessionsTable.id, sessionId));
  // Completion point (comprehension finished): generate flashcards in the
  // background so a generation failure can't roll back the completed session.
  void generateFlashcardsForSession(sessionId);
}

export default router;
