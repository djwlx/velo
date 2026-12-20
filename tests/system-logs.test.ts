import { afterAll, test } from 'bun:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  listSystemLogDates,
  listSystemLogEntries,
  parseSystemLogLine,
} from '../src/modules/system-logs/log-files.js';
import { getSystemLogsPage, parseSystemLogQuery } from '../src/modules/system-logs/service.js';
import { formatLocalDate } from '../src/utils/time.js';

const temporaryDirectories: string[] = [];

function createLogsDirectory(): string {
  const directory = mkdtempSync(path.join(os.tmpdir(), 'velo-logs-'));
  temporaryDirectories.push(directory);
  mkdirSync(directory, { recursive: true });
  return directory;
}

afterAll(() => {
  for (const directory of temporaryDirectories) {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('parses structured pino records and ignores malformed lines', () => {
  const entry = parseSystemLogLine(
    JSON.stringify({
      level: 'info',
      time: '2026-12-20 10:00:00.000',
      timeMs: 1766167200000,
      pid: 123,
      hostname: 'host',
      msg: 'request completed',
      requestId: 'req-1',
      status: 200,
    }),
    '2026-12-20.info.log',
    3,
  );

  assert.deepEqual(entry, {
    id: '2026-12-20.info.log:3',
    level: 'info',
    time: '2026-12-20 10:00:00.000',
    timeMs: 1766167200000,
    message: 'request completed',
    fields: { msg: 'request completed', requestId: 'req-1', status: 200 },
    file: '2026-12-20.info.log',
    line: 3,
  });
  assert.equal(parseSystemLogLine('not-json', 'file.log', 1), null);
  assert.equal(parseSystemLogLine('{"level":"unknown","msg":"x"}', 'file.log', 1), null);

  const numericLevel = parseSystemLogLine(
    JSON.stringify({ level: 50, time: 1766167200000, msg: 'numeric error' }),
    '2026-12-20.error.log',
    1,
  );
  assert.equal(numericLevel?.level, 'error');
  assert.equal(numericLevel?.timeMs, 1766167200000);
});

test('reads daily log files newest first and supports level filtering and pagination', async () => {
  const directory = createLogsDirectory();

  writeFileSync(
    path.join(directory, '2026-12-20.info.log'),
    [
      '{"level":"info","time":"2026-12-20 10:00:00.000","timeMs":1000,"msg":"newest info","status":200}',
      'invalid line',
      '{"level":"debug","time":"2026-12-20 09:00:00.000","timeMs":500,"msg":"debug detail"}',
    ].join('\n'),
  );
  writeFileSync(
    path.join(directory, '2026-12-20.error.log'),
    '{"level":"error","time":"2026-12-20 11:00:00.000","timeMs":2000,"msg":"latest error"}\n',
  );
  writeFileSync(
    path.join(directory, '2026-12-19.info.log'),
    '{"level":"warn","time":"2026-12-19 12:00:00.000","timeMs":300,"msg":"older warn"}\n',
  );
  writeFileSync(path.join(directory, 'notes.txt'), 'ignored');

  const entries = await listSystemLogEntries(directory);
  assert.deepEqual(
    entries.map((entry) => entry.message),
    ['latest error', 'newest info', 'debug detail', 'older warn'],
  );
  assert.equal(entries[1]?.fields.status, 200);
  assert.deepEqual(
    (await listSystemLogEntries(directory, '2026-12-19')).map((entry) => entry.message),
    ['older warn'],
  );
  assert.deepEqual(await listSystemLogDates(directory), ['2026-12-20', '2026-12-19']);

  const firstPage = await getSystemLogsPage(
    { date: '2026-12-20', page: 1, pageSize: 2 },
    directory,
  );
  assert.equal(firstPage.date, '2026-12-20');
  assert.deepEqual(firstPage.availableDates, ['2026-12-20', '2026-12-19']);
  assert.equal(firstPage.total, 3);
  assert.equal(firstPage.page, 1);
  assert.equal(firstPage.pageSize, 2);
  assert.deepEqual(firstPage.levelCounts, {
    trace: 0,
    debug: 1,
    info: 1,
    warn: 0,
    error: 1,
    fatal: 0,
  });
  assert.deepEqual(
    firstPage.items.map((entry) => entry.message),
    ['latest error', 'newest info'],
  );

  const secondPage = await getSystemLogsPage(
    { date: '2026-12-20', page: 2, pageSize: 2 },
    directory,
  );
  assert.deepEqual(
    secondPage.items.map((entry) => entry.message),
    ['debug detail'],
  );

  const filtered = await getSystemLogsPage(
    { date: '2026-12-20', level: 'error', page: 1, pageSize: 50 },
    directory,
  );
  assert.equal(filtered.total, 1);
  assert.equal(filtered.items[0]?.message, 'latest error');
  assert.equal(filtered.levelCounts.info, 1);

  const previousDay = await getSystemLogsPage(
    { date: '2026-12-19', page: 1, pageSize: 50 },
    directory,
  );
  assert.deepEqual(
    previousDay.items.map((entry) => entry.message),
    ['older warn'],
  );
  assert.equal(previousDay.levelCounts.warn, 1);
});

test('missing log directory returns an empty page', async () => {
  const directory = path.join(createLogsDirectory(), 'missing');
  const result = await getSystemLogsPage({ date: '2026-12-20', page: 1, pageSize: 50 }, directory);
  assert.equal(result.total, 0);
  assert.deepEqual(result.availableDates, []);
  assert.deepEqual(result.items, []);
});

test('validates and defaults log query date, pagination and level', () => {
  assert.deepEqual(
    parseSystemLogQuery({ date: '2026-12-20', level: ' ERROR ', page: '2', pageSize: '100' }),
    {
      ok: true,
      value: { date: '2026-12-20', level: 'error', page: 2, pageSize: 100 },
    },
  );
  assert.deepEqual(parseSystemLogQuery({}), {
    ok: true,
    value: { date: formatLocalDate(), page: 1, pageSize: 50 },
  });
  assert.deepEqual(parseSystemLogQuery({ level: 'verbose' }), {
    ok: false,
    message: 'invalidLogLevel',
  });
  for (const date of ['2026-02-30', '2026-13-01', '2026/12/20', 'not-a-date']) {
    assert.deepEqual(parseSystemLogQuery({ date }), {
      ok: false,
      message: 'invalidLogDate',
    });
  }
  for (const input of [
    { page: '0' },
    { page: 'abc' },
    { pageSize: '0' },
    { pageSize: '201' },
    { pageSize: '1.5' },
  ]) {
    assert.deepEqual(parseSystemLogQuery(input), {
      ok: false,
      message: 'invalidPagination',
    });
  }
});
