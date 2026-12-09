import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  linkSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';

import { readAppSecret } from '../src/config/app-secret.js';
import { initializeServer } from '../src/server/initialize.js';

const directories: string[] = [];
const bootstrapPath = fileURLToPath(new URL('../src/bootstrap.ts', import.meta.url));
const tsx = import.meta.resolve('tsx');

function installation(): string {
  const directory = mkdtempSync(path.join(os.tmpdir(), 'velo-startup-'));
  directories.push(directory);
  mkdirSync(path.join(directory, 'data'), { mode: 0o700 });
  return directory;
}

function withDatabase<T>(directory: string, run: (sqlite: Database.Database) => T): T {
  const sqlite = new Database(path.join(directory, 'data/index.db'));
  try {
    return run(sqlite);
  } finally {
    sqlite.close();
  }
}

function prepareSchema(directory: string): void {
  withDatabase(directory, (sqlite) => {
    migrate(drizzle(sqlite), {
      migrationsFolder: fileURLToPath(new URL('../drizzle', import.meta.url)),
    });
  });
}

function keyPath(directory: string): string {
  return path.join(directory, 'data/app-secret');
}

after(() => {
  for (const directory of directories) rmSync(directory, { recursive: true, force: true });
});

test('fresh startup initializes one private key and reuses it on subsequent starts', () => {
  const directory = installation();
  assert.equal(initializeServer({ workingDirectory: directory }), undefined);
  const secret = readAppSecret(path.join(directory, 'data'));
  assert.match(secret, /^[A-Za-z0-9_-]{43}$/);
  if (process.platform !== 'win32') assert.equal(statSync(keyPath(directory)).mode & 0o777, 0o600);
  for (const folder of ['uploads', 'logs'])
    assert.ok(statSync(path.join(directory, 'data', folder)).isDirectory());
  const before = statSync(keyPath(directory));
  initializeServer({ workingDirectory: directory });
  assert.equal(readAppSecret(path.join(directory, 'data')), secret);
  assert.equal(statSync(keyPath(directory)).ino, before.ino);
  assert.equal(statSync(keyPath(directory)).mtimeMs, before.mtimeMs);
});

test('fresh startup creates only the current schema tables', () => {
  const directory = installation();
  initializeServer({ workingDirectory: directory });
  withDatabase(directory, (sqlite) => {
    const tables = sqlite
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'velo_%' ORDER BY name",
      )
      .all() as Array<{ name: string }>;
    assert.deepEqual(
      tables.map(({ name }) => name),
      [
        'velo_config',
        'velo_files_115',
        'velo_files_local',
        'velo_provider',
        'velo_role_permissions',
        'velo_roles',
        'velo_user_roles',
        'velo_users',
      ],
    );
  });
});

test('environment variables and both env files are ignored even on a fresh installation', () => {
  const original = process.env.APP_SECRET;
  try {
    process.env.APP_SECRET = 'ignored-environment-value';
    const directory = installation();
    writeFileSync(path.join(directory, '.env'), 'APP_SECRET=ignored-env-file');
    writeFileSync(path.join(directory, 'data/.env'), 'APP_SECRET=ignored-data-env-file');
    initializeServer({ workingDirectory: directory });
    const secret = readAppSecret(path.join(directory, 'data'));
    assert.match(secret, /^[A-Za-z0-9_-]{43}$/);
    assert.equal(readFileSync(path.join(directory, '.env'), 'utf8'), 'APP_SECRET=ignored-env-file');
    process.env.APP_SECRET = 'another-ignored-value';
    initializeServer({ workingDirectory: directory });
    assert.equal(readAppSecret(path.join(directory, 'data')), secret);
  } finally {
    if (original === undefined) delete process.env.APP_SECRET;
    else process.env.APP_SECRET = original;
  }
});

test('existing users or config without a key cannot be treated as a fresh installation', () => {
  for (const kind of ['user', 'config']) {
    const directory = installation();
    prepareSchema(directory);
    withDatabase(directory, (sqlite) => {
      if (kind === 'user')
        sqlite
          .prepare(
            'INSERT INTO velo_users (email, password_hash, created_at, updated_at) VALUES (?, ?, ?, ?)',
          )
          .run('synthetic@example.invalid', 'synthetic-hash', 0, 0);
      else
        sqlite
          .prepare(
            'INSERT INTO velo_config (key, value, created_at, updated_at) VALUES (?, ?, ?, ?)',
          )
          .run('cookie115', 'synthetic-config', 0, 0);
    });
    assert.throws(
      () => initializeServer({ workingDirectory: directory }),
      /Restore it from backup/,
    );
    assert.equal(existsSync(keyPath(directory)), false);
  }
});

test('missing, empty, oversized and invalid UTF-8 keys stop startup without replacement', () => {
  const directory = installation();
  initializeServer({ workingDirectory: directory });
  withDatabase(directory, (sqlite) => {
    sqlite
      .prepare(
        'INSERT INTO velo_users (email, password_hash, created_at, updated_at) VALUES (?, ?, ?, ?)',
      )
      .run('synthetic@example.invalid', 'synthetic-hash', 0, 0);
  });
  for (const value of [undefined, '', 'a'.repeat(4097), Buffer.from([0xff])]) {
    if (value === undefined) unlinkSync(keyPath(directory));
    else writeFileSync(keyPath(directory), value);
    assert.throws(() => initializeServer({ workingDirectory: directory }), /app-secret/);
    if (value === undefined) assert.equal(existsSync(keyPath(directory)), false);
  }
});

test(
  'persisted key permissions are corrected without changing its contents',
  { skip: process.platform === 'win32' },
  () => {
    const directory = installation();
    initializeServer({ workingDirectory: directory });
    const secret = readFileSync(keyPath(directory), 'utf8');
    chmodSync(keyPath(directory), 0o644);
    assert.equal(readAppSecret(path.join(directory, 'data')), secret);
    assert.equal(statSync(keyPath(directory)).mode & 0o777, 0o600);
  },
);

test(
  'linked keys are rejected without changing their targets',
  { skip: process.platform === 'win32' },
  () => {
    for (const kind of ['symlink', 'hardlink']) {
      const directory = installation();
      const target = path.join(directory, 'outside-secret');
      writeFileSync(target, 'outside-content', { mode: 0o644 });
      if (kind === 'symlink') symlinkSync(target, keyPath(directory));
      else linkSync(target, keyPath(directory));
      assert.throws(
        () => initializeServer({ workingDirectory: directory }),
        /symbolic links|private file/,
      );
      assert.equal(readFileSync(target, 'utf8'), 'outside-content');
      assert.equal(statSync(target).mode & 0o777, 0o644);
    }
  },
);

test(
  'data subdirectories must not be symbolic links',
  { skip: process.platform === 'win32' },
  () => {
    const target = installation();
    const external = path.join(target, 'data');
    chmodSync(external, 0o750);
    writeFileSync(path.join(external, 'keep.txt'), 'unchanged');
    for (const folder of ['uploads', 'logs']) {
      const other = installation();
      symlinkSync(external, path.join(other, 'data', folder));
      assert.throws(() => initializeServer({ workingDirectory: other }), /without symbolic links/);
    }
    const linked = installation();
    rmSync(path.join(linked, 'data'), { recursive: true });
    symlinkSync(external, path.join(linked, 'data'));
    assert.throws(() => initializeServer({ workingDirectory: linked }), /without symbolic links/);
    assert.equal(statSync(external).mode & 0o777, 0o750);
    assert.equal(readFileSync(path.join(external, 'keep.txt'), 'utf8'), 'unchanged');
  },
);

test('CLI ignores external secrets and fails before serving if the persisted key is missing', async () => {
  const directory = installation();
  const run = (args = ['--migrate-only']) =>
    promisify(execFile)(process.execPath, ['--import', tsx, bootstrapPath, ...args], {
      cwd: directory,
      env: { ...process.env, APP_SECRET: 'synthetic-secret-must-not-be-logged' },
    });
  const first = await run();
  assert.match(first.stdout, /Server data and migrations are ready/);
  await run();
  withDatabase(directory, (sqlite) => {
    sqlite
      .prepare(
        'INSERT INTO velo_users (email, password_hash, created_at, updated_at) VALUES (?, ?, ?, ?)',
      )
      .run('synthetic@example.invalid', 'synthetic-hash', 0, 0);
  });
  unlinkSync(keyPath(directory));
  await assert.rejects(
    run([]),
    (error: Error & { code: number; stdout: string; stderr: string }) => {
      assert.equal(error.code, 1);
      assert.match(error.stderr, /restore it from backup/);
      assert.doesNotMatch(error.stdout + error.stderr, /synthetic-secret-must-not-be-logged/);
      return true;
    },
  );
});
