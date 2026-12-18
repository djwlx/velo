import { test } from 'bun:test';
import assert from 'node:assert/strict';

import {
  parsePicSearchQuery,
  parseRandomPicQuery,
} from '../src/modules/integration/schema.js';

test('parses random pic query with provider aliases', () => {
  assert.deepEqual(
    parseRandomPicQuery({ category: '2', keyword: ' cat ', provider: 'yande.re' }),
    {
      ok: true,
      value: { category: 2, keyword: 'cat', provider: 'yandere' },
    },
  );
  assert.deepEqual(parseRandomPicQuery({}), { ok: true, value: {} });
});

test('rejects invalid random pic query values', () => {
  assert.deepEqual(parseRandomPicQuery({ category: '3' }), {
    ok: false,
    message: 'invalidCategory',
  });
  assert.deepEqual(parseRandomPicQuery({ category: '1', provider: 'danbooru' }), {
    ok: false,
    message: 'invalidProvider',
  });
  assert.deepEqual(parseRandomPicQuery({ keyword: 'x'.repeat(201) }), {
    ok: false,
    message: 'invalidRequest',
  });
});

test('parses pic search pagination with defaults and bounds', () => {
  assert.deepEqual(parsePicSearchQuery({ keyword: ' cat ' }), {
    ok: true,
    value: { keyword: 'cat', page: 1, pageSize: 20 },
  });
  assert.deepEqual(
    parsePicSearchQuery({
      provider: 'pixibb',
      category: '1',
      page: '2',
      pageSize: '100',
    }),
    {
      ok: true,
      value: { provider: 'pixibb', category: 1, page: 2, pageSize: 100 },
    },
  );
  for (const input of [
    { page: '0' },
    { page: 'abc' },
    { pageSize: '0' },
    { pageSize: '101' },
    { pageSize: '1.5' },
  ]) {
    assert.deepEqual(parsePicSearchQuery(input), {
      ok: false,
      message: 'invalidPagination',
    });
  }
});
