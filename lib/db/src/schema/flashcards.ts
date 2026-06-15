import {
  pgTable,
  serial,
  text,
  integer,
  real,
  timestamp,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

import { studySessionsTable } from "./studySessions";

export const flashcardsTable = pgTable("flashcards", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull(),
  sessionId: integer("session_id")
    .notNull()
    .references(() => studySessionsTable.id, { onDelete: "cascade" }),
  topic: text("topic"),
  subject: text("subject"),
  front: text("front").notNull(),
  back: text("back").notNull(),
  // SM-2 scheduling state.
  easinessFactor: real("easiness_factor").notNull().default(2.5),
  repetitions: integer("repetitions").notNull().default(0),
  interval: integer("interval").notNull().default(0),
  dueAt: timestamp("due_at").notNull().defaultNow(),
  lastReviewedAt: timestamp("last_reviewed_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertFlashcardSchema = createInsertSchema(flashcardsTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertFlashcard = z.infer<typeof insertFlashcardSchema>;
export type Flashcard = typeof flashcardsTable.$inferSelect;
