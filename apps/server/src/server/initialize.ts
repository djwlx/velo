import { ensureAppSecret } from '../config/app-secret.js';
import { migrateDatabase, openDatabase } from './database.js';
import { ensureDataDirectories, resolveDataPaths } from './paths.js';

export function initializeServer(): void {
  const paths = resolveDataPaths();
  ensureDataDirectories(paths);

  const sqlite = openDatabase(paths.database);
  try {
    migrateDatabase(sqlite, paths.migrations);
    ensureAppSecret(paths.data, sqlite);
  } finally {
    sqlite.close();
  }
}
