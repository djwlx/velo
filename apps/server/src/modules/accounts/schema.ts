import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const providerAccounts = sqliteTable('velo_provider', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  provider: text('provider').notNull().unique(),
  name: text('name').notNull(),
  credentials: text('credentials', { mode: 'json' }).notNull(),
  settings: text('settings', { mode: 'json' }).notNull(),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
});
