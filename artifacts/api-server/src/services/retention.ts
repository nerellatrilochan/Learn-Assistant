import type { Flashcard, CardReview } from "@workspace/db";
import { PASSING_GRADE } from "./sm2";

export interface TopicRetention {
  sessionId: number;
  topic: string | null;
  subject: string | null;
  cardCount: number;
  reviewedCardCount: number;
  retentionScore: number;
}

export interface RevisionStreak {
  current: number;
  longest: number;
}

const MATURITY_TARGET_DAYS = 21;

/** A single card's retention strength in [0, 1]. */
function cardStrength(card: Flashcard, reviews: CardReview[]): number {
  if (reviews.length === 0) {
    // Never reviewed yet — not retained.
    return 0;
  }
  const passed = reviews.filter((r) => r.grade >= PASSING_GRADE).length;
  const accuracy = passed / reviews.length;
  const maturity = Math.min(1, card.interval / MATURITY_TARGET_DAYS);
  // Accuracy dominates; maturity rewards cards that have survived long gaps.
  return accuracy * (0.4 + 0.6 * maturity);
}

/**
 * Per-session (topic) retention score in 0..100, computed from the topic's
 * cards and their review history.
 */
export function computeTopicRetention(
  cards: Flashcard[],
  reviews: CardReview[],
): TopicRetention[] {
  const reviewsByCard = new Map<number, CardReview[]>();
  for (const r of reviews) {
    const list = reviewsByCard.get(r.cardId);
    if (list) list.push(r);
    else reviewsByCard.set(r.cardId, [r]);
  }

  const bySession = new Map<number, Flashcard[]>();
  for (const c of cards) {
    const list = bySession.get(c.sessionId);
    if (list) list.push(c);
    else bySession.set(c.sessionId, [c]);
  }

  const result: TopicRetention[] = [];
  for (const [sessionId, sessionCards] of bySession) {
    let total = 0;
    let reviewedCardCount = 0;
    for (const card of sessionCards) {
      const cardReviews = reviewsByCard.get(card.id) ?? [];
      if (cardReviews.length > 0) reviewedCardCount += 1;
      total += cardStrength(card, cardReviews);
    }
    const retentionScore = sessionCards.length
      ? Math.round((total / sessionCards.length) * 100)
      : 0;
    result.push({
      sessionId,
      topic: sessionCards[0]?.topic ?? null,
      subject: sessionCards[0]?.subject ?? null,
      cardCount: sessionCards.length,
      reviewedCardCount,
      retentionScore,
    });
  }
  return result;
}

/** Convert a Date to a UTC calendar-day number (days since epoch). */
function utcDayNumber(date: Date): number {
  return Math.floor(date.getTime() / 86400000);
}

/**
 * Compute the revision streak (consecutive UTC days with any revision
 * activity). `activityDates` may include both card reviews and recall sessions.
 * `now` anchors the "current" streak to today's UTC day.
 */
export function computeRevisionStreak(
  activityDates: Date[],
  now: Date,
): RevisionStreak {
  if (activityDates.length === 0) {
    return { current: 0, longest: 0 };
  }

  const days = Array.from(
    new Set(activityDates.map(utcDayNumber)),
  ).sort((a, b) => a - b);

  // Longest run of consecutive days anywhere in the history.
  let longest = 1;
  let run = 1;
  for (let i = 1; i < days.length; i++) {
    if (days[i] === days[i - 1] + 1) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > longest) longest = run;
  }

  // Current streak counts back from today (or yesterday, if today is empty so
  // the streak is still "alive").
  const today = utcDayNumber(now);
  const daySet = new Set(days);
  let current = 0;
  let cursor: number;
  if (daySet.has(today)) {
    cursor = today;
  } else if (daySet.has(today - 1)) {
    cursor = today - 1;
  } else {
    return { current: 0, longest };
  }
  while (daySet.has(cursor)) {
    current += 1;
    cursor -= 1;
  }

  return { current, longest };
}
