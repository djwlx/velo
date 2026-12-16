import type { Database } from 'bun:sqlite';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { chmodSync, lstatSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const TAG_LENGTH = 16;
const MAX_SECRET_BYTES = 4096;

let cachedSecret: string | undefined;

export function readAppSecret(dataDirectory = path.resolve(process.cwd(), 'data')): string {
  const filename = path.join(dataDirectory, 'app-secret');
  try {
    const stat = lstatSync(filename);
    if (!stat.isFile()) {
      throw new Error('data/app-secret must be a regular file, without symbolic links.');
    }
    if (stat.nlink !== 1) {
      throw new Error('data/app-secret must be a private file.');
    }
    if (stat.size < 1 || stat.size > MAX_SECRET_BYTES) {
      throw new Error('data/app-secret must contain 1 to 4096 bytes.');
    }
    if ((stat.mode & 0o777) !== 0o600) chmodSync(filename, 0o600);

    let secret: string;
    try {
      secret = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(
        readFileSync(filename),
      );
    } catch (error) {
      throw new Error('data/app-secret must contain valid UTF-8.', { cause: error });
    }
    if (secret.length < 1) {
      throw new Error('data/app-secret must contain 1 to 4096 bytes.');
    }
    return secret;
  } catch (error) {
    if (error instanceof Error) throw error;
    throw new Error('Cannot read data/app-secret. Check permissions or restore it from backup.', {
      cause: error,
    });
  }
}

export function ensureAppSecret(dataDirectory: string, sqlite: Database): void {
  const filename = path.join(dataDirectory, 'app-secret');
  if (lstatSync(filename, { throwIfNoEntry: false })) {
    readAppSecret(dataDirectory);
    return;
  }

  const existing = sqlite
    .prepare(
      'SELECT EXISTS (SELECT 1 FROM velo_users) OR EXISTS (SELECT 1 FROM velo_config) AS present',
    )
    .get() as { present: number };
  if (existing.present) {
    throw new Error('Existing data has no app-secret file. Restore it from backup.');
  }

  writeFileSync(filename, randomBytes(32).toString('base64url'), {
    flag: 'wx',
    mode: 0o600,
  });
}

export function getAppSecret(): string {
  cachedSecret ??= readAppSecret();
  return cachedSecret;
}

function deriveKey(): Buffer {
  return createHash('sha256').update(getAppSecret(), 'utf8').digest();
}

export function encrypt(plaintext: string): string {
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, deriveKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString('base64');
}

export function decrypt(payload: string): string {
  const raw = Buffer.from(payload, 'base64');
  const iv = raw.subarray(0, IV_LENGTH);
  const tag = raw.subarray(IV_LENGTH, IV_LENGTH + TAG_LENGTH);
  const data = raw.subarray(IV_LENGTH + TAG_LENGTH);
  const decipher = createDecipheriv(ALGORITHM, deriveKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}
