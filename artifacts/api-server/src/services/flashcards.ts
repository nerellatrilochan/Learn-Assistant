import { and, asc, eq } from "drizzle-orm";
import {
  db,
  studySessionsTable,
  messagesTable,
  resourcesTable,
  comprehensionQuestionsTable,
  flashcardsTable,
} from "@workspace/db";
import { generateFlashcards, type StudyContext } from "./studyAssistant";
import { initialSm2State } from "./sm2";
import { logger } from "../lib/logger";

function buildStudyContent(
  messages: { role: string; content: string }[],
  resources: { title: string; description: string }[],
  questions: { question: string; userAnswer: string | null; feedback: string | null }[],
): string {
  const parts: string[] = [];

  if (resources.length) {
    parts.push(
      "Resources covered:\n" +
        resources
          .map((r) => `- ${r.title}: ${r.description}`)
          .join("\n"),
    );
  }

  const answered = questions.filter((q) => q.userAnswer !== null);
  if (answered.length) {
    parts.push(
      "Comprehension check:\n" +
        answered
          .map(
            (q) =>
              `Q: ${q.question}\nStudent answered: ${q.userAnswer}\nFeedback: ${q.feedback ?? ""}`,
          )
          .join("\n\n"),
    );
  }

  const convo = messages
    .filter((m) => m.content.trim())
    .map((m) => `${m.role === "assistant" ? "Tutor" : "Student"}: ${m.content}`)
    .join("\n");
  if (convo) {
    parts.push("Conversation:\n" + convo);
  }

  return parts.join("\n\n");
}

/**
 * Generate flashcards for a completed session and persist them with an initial
 * SM-2 state (due immediately). Idempotent: if cards already exist for the
 * session it does nothing. Never throws — failures are logged so they cannot
 * roll back or corrupt the session-completion flow.
 */
export async function generateFlashcardsForSession(
  sessionId: number,
): Promise<void> {
  try {
    const [session] = await db
      .select()
      .from(studySessionsTable)
      .where(eq(studySessionsTable.id, sessionId));
    if (!session) return;

    const existing = await db
      .select({ id: flashcardsTable.id })
      .from(flashcardsTable)
      .where(eq(flashcardsTable.sessionId, sessionId))
      .limit(1);
    if (existing.length > 0) return;

    const ctx: StudyContext = {
      studentClass: session.studentClass,
      board: session.board,
      subject: session.subject,
      topic: session.topic,
    };

    // Need at least a topic or subject to make meaningful cards.
    if (!ctx.topic?.trim() && !ctx.subject?.trim()) return;

    const [messages, resources, questions] = await Promise.all([
      db
        .select()
        .from(messagesTable)
        .where(eq(messagesTable.sessionId, sessionId))
        .orderBy(asc(messagesTable.id)),
      db
        .select()
        .from(resourcesTable)
        .where(eq(resourcesTable.sessionId, sessionId))
        .orderBy(asc(resourcesTable.position)),
      db
        .select()
        .from(comprehensionQuestionsTable)
        .where(eq(comprehensionQuestionsTable.sessionId, sessionId))
        .orderBy(asc(comprehensionQuestionsTable.position)),
    ]);

    const content = buildStudyContent(messages, resources, questions);
    const cards = await generateFlashcards(ctx, content);
    if (cards.length === 0) return;

    // Re-check idempotency right before insert to reduce the chance that two
    // completion paths (time cap + comprehension) both insert.
    const stillEmpty = await db
      .select({ id: flashcardsTable.id })
      .from(flashcardsTable)
      .where(eq(flashcardsTable.sessionId, sessionId))
      .limit(1);
    if (stillEmpty.length > 0) return;

    const seed = initialSm2State();
    const now = new Date();
    await db.insert(flashcardsTable).values(
      cards.map((c) => ({
        userId: session.userId,
        sessionId,
        topic: session.topic,
        subject: session.subject,
        front: c.front,
        back: c.back,
        easinessFactor: seed.easinessFactor,
        repetitions: seed.repetitions,
        interval: seed.interval,
        dueAt: now,
      })),
    );

    logger.info(
      { sessionId, count: cards.length },
      "generated flashcards for completed session",
    );
  } catch (err) {
    // Generation must never corrupt completion state — swallow and log.
    logger.error({ err, sessionId }, "flashcard generation failed");
  }
}

// Re-export so callers can reference owned-card helpers from one place.
export { flashcardsTable };
export const ownedCardFilter = (id: number, userId: string) =>
  and(eq(flashcardsTable.id, id), eq(flashcardsTable.userId, userId));
