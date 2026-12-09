import { chmodSync, lstatSync } from 'node:fs';

import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';



export function openDatabase(filename: string): Database.Database {
  const stat = lstatSync(filename, { throwIfNoEntry: false });
  if (stat && !stat.isFile()) {
    throw new Error(
      'Startup database paths must be regular files, without symbolic links.',
    );
  }

  const sqlite = new Database(filename);
  chmodSync(filename, 0o600);
  sqlite.pragma('foreign_keys = ON');
  return sqlite;
}

export function migrateDatabase(sqlite: Database.Database, migrationsFolder: string): void {
  migrate(drizzle(sqlite), { migrationsFolder });
}
