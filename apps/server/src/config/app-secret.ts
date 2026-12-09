import { randomBytes } from 'node:crypto';
import { chmodSync, lstatSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import type Database from 'better-sqlite3';

import { StartupError } from '../libs/startup-error.js';

const MAX_SECRET_BYTES = 4096;

export function readAppSecret(dataDirectory = path.resolve(process.cwd(), 'data')): string {
  const filename = path.join(dataDirectory, 'app-secret');
  try {
    const stat = lstatSync(filename);
    if (!stat.isFile()) {
      throw new StartupError('data/app-secret must be a regular file, without symbolic links.');
    }
    if (stat.nlink !== 1) {
      throw new StartupError('data/app-secret must be a private file.');
    }
    if (stat.size < 1 || stat.size > MAX_SECRET_BYTES) {
      throw new StartupError('data/app-secret must contain 1 to 4096 bytes.');
    }
    if ((stat.mode & 0o777) !== 0o600) chmodSync(filename, 0o600);

    const secret = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(
      readFileSync(filename),
    );
    if (secret.length < 1) {
      throw new StartupError('data/app-secret must contain 1 to 4096 bytes.');
    }
    return secret;
  } catch (error) {
    if (error instanceof StartupError) throw error;
    throw new StartupError(
      'Cannot read data/app-secret. Check permissions or restore it from backup.',
    );
  }
}

export function ensureAppSecret(dataDirectory: string, sqlite: Database.Database): void {
  const filename = path.join(dataDirectory, 'app-secret');
  if (lstatSync(filename, { throwIfNoEntry: false })) {
    readAppSecret(dataDirectory);
    return;
  }

  const existing = sqlite
    .prepare(
      'SELECT EXISTS (SELECT 1 FROM velo_users) OR EXISTS (SELECT 1 FROM velo_config) OR EXISTS (SELECT 1 FROM velo_provider) AS present',
    )
    .get() as { present: number };
  if (existing.present) {
    throw new StartupError('Existing data has no app-secret file. Restore it from backup.');
  }

  writeFileSync(filename, randomBytes(32).toString('base64url'), {
    flag: 'wx',
    mode: 0o600,
  });
}
