import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

import { getAccountProvider } from '../../modules/accounts/providers.js';
import { readAppSecret } from '../../config/app-secret.js';
import type { MigrationContext } from '../types.js';
import { MigrationError } from '../types.js';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const TAG_LENGTH = 16;

type LegacyRow = {
  key: string;
  value: string;
  created_at: number;
  updated_at: number;
};

function deriveKey(secret: string): Buffer {
  return createHash('sha256').update(secret, 'utf8').digest();
}

function encrypt(value: string, secret: string): string {
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, deriveKey(secret), iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64');
}

function decrypt(value: string, secret: string): string {
  const raw = Buffer.from(value, 'base64');
  const iv = raw.subarray(0, IV_LENGTH);
  const tag = raw.subarray(IV_LENGTH, IV_LENGTH + TAG_LENGTH);
  const data = raw.subarray(IV_LENGTH + TAG_LENGTH);
  const decipher = createDecipheriv(ALGORITHM, deriveKey(secret), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}

function decryptOrRaw(value: string, secret: string): string {
  try {
    return decrypt(value, secret);
  } catch {
    return value;
  }
}

export function up({ sqlite, dataDirectory }: MigrationContext): undefined {
  const rows = sqlite
    .prepare(
      "SELECT key, value, created_at, updated_at FROM velo_config WHERE key = 'cookie115'",
    )
    .all() as LegacyRow[];
  if (rows.length === 0) return;

  const provider = getAccountProvider('115');
  if (!provider) {
    throw new MigrationError('Cannot migrate the legacy 115 account.');
  }

  const secret = readAppSecret(dataDirectory);
  const cookieRow = rows.find((row) => row.key === 'cookie115');
  if (cookieRow) {
    const cookie = decryptOrRaw(cookieRow.value, secret);
    if (cookie) {
      sqlite
        .prepare(`
          INSERT INTO velo_provider
            (provider, name, credentials, settings, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?)
          ON CONFLICT(provider) DO NOTHING
        `)
        .run(
          provider.id,
          provider.name,
          JSON.stringify({ cookie: encrypt(cookie, secret) }),
          JSON.stringify({}),
          cookieRow.created_at,
          cookieRow.updated_at,
        );
    }
  }

  // Remove the legacy key-value account storage.
  sqlite
    .prepare("DELETE FROM velo_config WHERE key IN ('cookie115', 'accounts')")
    .run();
}
