import { Router, type IRouter } from "express";
import { eq, sql } from "drizzle-orm";
import {
  db,
  flashcardsTable,
  recallSessionsTable,
  cardReviewsTable,
} from "@workspace/db";
import { requireAuth, type AuthedRequest } from "../middlewares/requireAuth";
import {
  generateRecallPrompt,
  evaluateRecall,
} from "../services/studyAssistant";
import { computeRevisionStreak } from "../services/retention";

const router: IRouter = Router();

// GET /recall/prompt — serve an active-recall prompt from a learned topic.
router.get("/recall/prompt", requireAuth, async (req, res) => {
  const userId = (req as AuthedRequest).userId;

  // Pick a random topic the student has actually studied (has cards for).
  const [card] = await db
    .select({
      topic: flashcardsTable.topic,
      subject: flashcardsTable.subject,
    })
    .from(flashcardsTable)
    .where(eq(flashcardsTable.userId, userId))
    .orderBy(sql`random()`)
    .limit(1);

  if (!card || !card.topic?.trim()) {
    return res.status(404).json({
      error:
        "No topics to recall yet. Finish a study session to unlock active recall.",
    });
  }

  try {
    const prompt = await generateRecallPrompt(card.topic, card.subject);
    return res.json({ topic: card.topic, subject: card.subject, prompt });
  } catch {
    return res
      .status(502)
      .json({ error: "Couldn't generate a recall prompt right now." });
  }
});

// POST /recall/submit — evaluate the student's explanation and log the activity.
router.post("/recall/submit", requireAuth, async (req, res) => {
  const userId = (req as AuthedRequest).userId;

  const topic =
    typeof req.body?.topic === "string" ? req.body.topic.trim() : "";
  const prompt =
    typeof req.body?.prompt === "string" ? req.body.prompt.trim() : "";
  const explanation =
    typeof req.body?.explanation === "string"
      ? req.body.explanation.trim()
      : "";
  const subject =
    typeof req.body?.subject === "string" && req.body.subject.trim()
      ? req.body.subject.trim()
      : null;

  if (!topic || !prompt || !explanation) {
    return res
      .status(400)
      .json({ error: "topic, prompt, and explanation are required" });
  }

  let feedback: string;
  try {
    const result = await evaluateRecall(topic, subject, prompt, explanation);
    feedback = result.feedback;
  } catch {
    return res
      .status(502)
      .json({ error: "Couldn't evaluate your explanation right now." });
  }

  const now = new Date();
  await db.insert(recallSessionsTable).values({
    userId,
    topic,
    subject,
    prompt,
    explanation,
    feedback,
    createdAt: now,
  });

  const [reviews, recalls] = await Promise.all([
    db
      .select({ reviewedAt: cardReviewsTable.reviewedAt })
      .from(cardReviewsTable)
      .where(eq(cardReviewsTable.userId, userId)),
    db
      .select({ createdAt: recallSessionsTable.createdAt })
      .from(recallSessionsTable)
      .where(eq(recallSessionsTable.userId, userId)),
  ]);
  const streak = computeRevisionStreak(
    [
      ...reviews.map((r) => r.reviewedAt),
      ...recalls.map((r) => r.createdAt),
    ],
    now,
  );

  return res.json({ feedback, streak });
});

export default router;
