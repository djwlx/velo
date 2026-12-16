import { Database } from 'bun:sqlite';
import path from 'node:path';

import { drizzle } from 'drizzle-orm/bun-sqlite';

export const DATA_DIRECTORY = path.resolve(process.cwd(), 'data');

const sqlite = new Database(path.join(DATA_DIRECTORY, 'index.db'));
sqlite.exec('PRAGMA foreign_keys = ON');

export const db = drizzle(sqlite);

// Drizzle's bun-sqlite driver types `run()` as void, but Bun returns the statement run result.
export function getRunChanges(result: unknown): number {
  return (result as { changes?: number } | undefined)?.changes ?? 0;
}
