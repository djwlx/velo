import { Database } from 'bun:sqlite';
import { chmodSync, lstatSync } from 'node:fs';

import { drizzle } from 'drizzle-orm/bun-sqlite';
import { migrate } from 'drizzle-orm/bun-sqlite/migrator';

export function openDatabase(filename: string): Database {
  const stat = lstatSync(filename, { throwIfNoEntry: false });
  if (stat && !stat.isFile()) {
    throw new Error('Startup database paths must be regular files, without symbolic links.');
  }

  const sqlite = new Database(filename);
  chmodSync(filename, 0o600);
  sqlite.exec('PRAGMA foreign_keys = ON');
  return sqlite;
}

export function migrateDatabase(sqlite: Database, migrationsFolder: string): void {
  migrate(drizzle(sqlite), { migrationsFolder });
}
