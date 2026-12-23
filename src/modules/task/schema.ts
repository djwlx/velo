import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const tasks = sqliteTable(
  'velo_tasks',
  {
    id: text('id').primaryKey(),
    type: text('type').notNull(),
    status: text('status').notNull().default('pending'),
    title: text('title').notNull().default(''),
    batchId: text('batch_id').notNull(),
    scope: text('scope').notNull().default(''),
    dependsOnId: text('depends_on_id'),
    extra: text('extra').notNull().default('{}'),
    result: text('result'),
    progressCurrent: integer('progress_current').notNull().default(0),
    progressTotal: integer('progress_total').notNull().default(0),
    progressMessage: text('progress_message').notNull().default(''),
    error: text('error').notNull().default(''),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    startedAt: integer('started_at', { mode: 'timestamp_ms' }),
    finishedAt: integer('finished_at', { mode: 'timestamp_ms' }),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    index('velo_tasks_status_idx').on(table.status),
    index('velo_tasks_type_scope_idx').on(table.type, table.scope),
    index('velo_tasks_batch_idx').on(table.batchId),
    index('velo_tasks_created_at_idx').on(table.createdAt),
  ],
);

export type TaskRow = typeof tasks.$inferSelect;
export type NewTaskRow = typeof tasks.$inferInsert;
