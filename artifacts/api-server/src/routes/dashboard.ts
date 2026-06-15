import { Router, type IRouter } from "express";
import { desc, eq, inArray } from "drizzle-orm";
import {
  db,
  studySessionsTable,
  resourcesTable,
  comprehensionQuestionsTable,
} from "@workspace/db";
import { requireAuth, type AuthedRequest } from "../middlewares/requireAuth";
import { serializeSession } from "../services/serialize";

const router: IRouter = Router();

// GET /dashboard/summary
router.get("/dashboard/summary", requireAuth, async (req, res) => {
  const userId = (req as AuthedRequest).userId;

  const sessions = await db
    .select()
    .from(studySessionsTable)
    .where(eq(studySessionsTable.userId, userId))
    .orderBy(desc(studySessionsTable.lastActivityAt));

  if (sessions.length === 0) {
    return res.json({
      activeTopics: 0,
      completedTopics: 0,
      totalResourcesCompleted: 0,
      totalQuestionsAnswered: 0,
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
    lastSession,
  });
});

export default router;
