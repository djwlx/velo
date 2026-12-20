import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

import { users } from '../auth/user/schema.js';

export const uploadedFiles = sqliteTable(
  'velo_files_local',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    relativePath: text('relative_path').notNull(),
    originalName: text('original_name').notNull(),
    contentType: text('content_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    uploaderId: integer('uploader_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    uniqueIndex('velo_files_local_relative_path_unique').on(table.relativePath),
    index('velo_files_local_uploader_created_at_idx').on(table.uploaderId, table.createdAt),
  ],
);
