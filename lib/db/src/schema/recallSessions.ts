import { pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const recallSessionsTable = pgTable("recall_sessions", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull(),
  topic: text("topic"),
  subject: text("subject"),
  prompt: text("prompt").notNull(),
  explanation: text("explanation").notNull(),
  feedback: text("feedback").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const insertRecallSessionSchema = createInsertSchema(
  recallSessionsTable,
).omit({
  id: true,
  createdAt: true,
});

export type InsertRecallSession = z.infer<typeof insertRecallSessionSchema>;
export type RecallSession = typeof recallSessionsTable.$inferSelect;
