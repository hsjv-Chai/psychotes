import { sqliteTable, integer, text, index } from 'drizzle-orm/sqlite-core';

export const banks = sqliteTable('banks', {
  slot: integer('slot').primaryKey(),
  name: text('name').notNull(),
  questions: text('questions').notNull(),
  revision: text('revision').notNull(),
});

export const forms = sqliteTable('forms', {
  token: text('token').primaryKey(),
  mode: text('mode').notNull(),
  questions: text('questions').notNull(),
  answers: text('answers'),
  receipt: text('receipt').notNull().unique(),
  submitted: integer('submitted'),
  excludedFromStats: integer('excluded_from_stats', {mode: 'boolean'}).notNull().default(false),
  aiUse: integer('ai_use'),
  reviewScope: text('review_scope'),
  reviewIndices: text('review_indices'),
  reviewAnswers: text('review_answers'),
  reviewSubmitted: integer('review_submitted'),
}, t => [index('forms_mode_submitted').on(t.mode, t.submitted)]);
