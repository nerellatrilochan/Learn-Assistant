import { Router, type IRouter } from "express";
import { and, asc, eq, lte } from "drizzle-orm";
import {
  db,
  flashcardsTable,
  cardReviewsTable,
  recallSessionsTable,
} from "@workspace/db";
import { requireAuth, type AuthedRequest } from "../middlewares/requireAuth";
import { serializeFlashcard } from "../services/serialize";
import { scheduleCard } from "../services/sm2";
import { computeRevisionStreak } from "../services/retention";

const router: IRouter = Router();

const DAILY_CAP = 30;

async function currentStreak(userId: string) {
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
  const dates = [
    ...reviews.map((r) => r.reviewedAt),
    ...recalls.map((r) => r.createdAt),
  ];
  return computeRevisionStreak(dates, new Date());
}

// GET /revision/queue — cards due now (UTC), oldest first, capped per day.
router.get("/revision/queue", requireAuth, async (req, res) => {
  const userId = (req as AuthedRequest).userId;
  const now = new Date();

  const due = await db
    .select()
    .from(flashcardsTable)
    .where(
      and(
        eq(flashcardsTable.userId, userId),
        lte(flashcardsTable.dueAt, now),
      ),
    )
    .orderBy(asc(flashcardsTable.dueAt));

  return res.json({
    dueCount: due.length,
    cap: DAILY_CAP,
    cards: due.slice(0, DAILY_CAP).map(serializeFlashcard),
  });
});

// POST /revision/cards/:id/review — grade recall, reschedule via SM-2.
router.post("/revision/cards/:id/review", requireAuth, async (req, res) => {
  const userId = (req as AuthedRequest).userId;
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    return res.status(404).json({ error: "Card not found" });
  }

  const grade = Number(req.body?.grade);
  if (!Number.isInteger(grade) || grade < 0 || grade > 5) {
    return res
      .status(400)
      .json({ error: "grade must be an integer from 0 to 5" });
  }

  const [card] = await db
    .select()
    .from(flashcardsTable)
    .where(and(eq(flashcardsTable.id, id), eq(flashcardsTable.userId, userId)));
  if (!card) {
    return res.status(404).json({ error: "Card not found" });
  }

  const now = new Date();
  const next = scheduleCard(
    {
      easinessFactor: card.easinessFactor,
      repetitions: card.repetitions,
      interval: card.interval,
    },
    grade,
    now,
  );

  const [updated] = await db
    .update(flashcardsTable)
    .set({
      easinessFactor: next.easinessFactor,
      repetitions: next.repetitions,
      interval: next.interval,
      dueAt: next.dueAt,
      lastReviewedAt: next.lastReviewedAt,
      updatedAt: now,
    })
    .where(eq(flashcardsTable.id, id))
    .returning();

  await db.insert(cardReviewsTable).values({
    cardId: id,
    userId,
    grade,
    interval: next.interval,
    reviewedAt: now,
  });

  const streak = await currentStreak(userId);

  return res.json({
    card: serializeFlashcard(updated),
    streak,
  });
});

export default router;
