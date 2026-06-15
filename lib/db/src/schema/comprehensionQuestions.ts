import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  timestamp,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

import { studySessionsTable } from "./studySessions";

export const comprehensionQuestionsTable = pgTable("comprehension_questions", {
  id: serial("id").primaryKey(),
  sessionId: integer("session_id")
    .notNull()
    .references(() => studySessionsTable.id, { onDelete: "cascade" }),
  question: text("question").notNull(),
  position: integer("position").notNull(),
  userAnswer: text("user_answer"),
  correct: boolean("correct"),
  feedback: text("feedback"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  answeredAt: timestamp("answered_at"),
});

export const insertComprehensionQuestionSchema = createInsertSchema(
  comprehensionQuestionsTable,
).omit({
  id: true,
  createdAt: true,
});

export type InsertComprehensionQuestion = z.infer<
  typeof insertComprehensionQuestionSchema
>;
export type ComprehensionQuestion =
  typeof comprehensionQuestionsTable.$inferSelect;
