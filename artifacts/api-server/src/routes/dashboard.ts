import { Router, type IRouter } from "express";
import { desc, eq, inArray, lte, and } from "drizzle-orm";
import {
  db,
  studySessionsTable,
  resourcesTable,
  comprehensionQuestionsTable,
  flashcardsTable,
  cardReviewsTable,
  recallSessionsTable,
} from "@workspace/db";
import { requireAuth, type AuthedRequest } from "../middlewares/requireAuth";
import { serializeSession } from "../services/serialize";
import {
  computeTopicRetention,
  computeRevisionStreak,
} from "../services/retention";

const router: IRouter = Router();

// GET /dashboard/summary
router.get("/dashboard/summary", requireAuth, async (req, res) => {
  const userId = (req as AuthedRequest).userId;
  const now = new Date();

  const sessions = await db
    .select()
    .from(studySessionsTable)
    .where(eq(studySessionsTable.userId, userId))
    .orderBy(desc(studySessionsTable.lastActivityAt));

  // Retention / revision data is independent of whether any sessions exist.
  const [cards, reviews, recalls] = await Promise.all([
    db.select().from(flashcardsTable).where(eq(flashcardsTable.userId, userId)),
    db
      .select()
      .from(cardReviewsTable)
      .where(eq(cardReviewsTable.userId, userId)),
    db
      .select({ createdAt: recallSessionsTable.createdAt })
      .from(recallSessionsTable)
      .where(eq(recallSessionsTable.userId, userId)),
  ]);

  const dueCount = (
    await db
      .select({ id: flashcardsTable.id })
      .from(flashcardsTable)
      .where(
        and(
          eq(flashcardsTable.userId, userId),
          lte(flashcardsTable.dueAt, now),
        ),
      )
  ).length;

  const topicRetention = computeTopicRetention(cards, reviews);
  const revisionStreak = computeRevisionStreak(
    [
      ...reviews.map((r) => r.reviewedAt),
      ...recalls.map((r) => r.createdAt),
    ],
    now,
  );

  if (sessions.length === 0) {
    return res.json({
      activeTopics: 0,
      completedTopics: 0,
      totalResourcesCompleted: 0,
      totalQuestionsAnswered: 0,
      totalCards: cards.length,
      dueCount,
      revisionStreak,
      topicRetention,
      lastSession: null,
    });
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

  const activeTopics = sessions.filter((s) => s.status !== "completed").length;
  const completedTopics = sessions.filter(
    (s) => s.status === "completed",
  ).length;
  const totalResourcesCompleted = resources.filter((r) => r.done).length;
  const totalQuestionsAnswered = questions.filter(
    (q) => q.userAnswer !== null,
  ).length;

  const last = sessions[0];
  const lastSession = serializeSession(
    last,
    resources.filter((r) => r.sessionId === last.id),
    questions.filter((q) => q.sessionId === last.id),
  );

  return res.json({
    activeTopics,
    completedTopics,
    totalResourcesCompleted,
    totalQuestionsAnswered,
    totalCards: cards.length,
    dueCount,
    revisionStreak,
    topicRetention,
    lastSession,
  });
});

export default router;
