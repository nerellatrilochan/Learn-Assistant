import {
  pgTable,
  serial,
  text,
  integer,
  timestamp,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

import { flashcardsTable } from "./flashcards";

export const cardReviewsTable = pgTable("card_reviews", {
  id: serial("id").primaryKey(),
  cardId: integer("card_id")
    .notNull()
    .references(() => flashcardsTable.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull(),
  grade: integer("grade").notNull(),
  interval: integer("interval").notNull(),
  reviewedAt: timestamp("reviewed_at").notNull().defaultNow(),
});

export const insertCardReviewSchema = createInsertSchema(cardReviewsTable).omit({
  id: true,
});

export type InsertCardReview = z.infer<typeof insertCardReviewSchema>;
export type CardReview = typeof cardReviewsTable.$inferSelect;
