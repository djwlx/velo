import assert from 'node:assert/strict';
import { test } from 'node:test';

import { parseCacheIdsRequest } from '../src/modules/pan115/services/cache-ids.js';
import {
  createVideoResponseHeaders,
  parseExcludedPickCodes,
} from '../src/modules/pan115/services/video.js';

test('accepts a single cid with the default delay', () => {
  assert.deepEqual(parseCacheIdsRequest({ cid: '12345' }), {
    cids: ['12345'],
    delayMs: 500,
  });
});

test('accepts and deduplicates a cid array with a custom delay', () => {
  assert.deepEqual(parseCacheIdsRequest({ cid: ['12', '34', '12'], delayMs: 1000 }), {
    cids: ['12', '34'],
    delayMs: 1000,
  });
});

test('rejects malformed cids, delays, and payloads', () => {
  assert.equal(parseCacheIdsRequest({}), undefined);
  assert.equal(parseCacheIdsRequest({ cid: 'abc' }), undefined);
  assert.equal(parseCacheIdsRequest({ cid: [] }), undefined);
  assert.equal(parseCacheIdsRequest({ cid: ['1', 'bad'] }), undefined);
  assert.equal(parseCacheIdsRequest({ cid: '1', delayMs: -1 }), undefined);
  assert.equal(parseCacheIdsRequest({ cid: '1', delayMs: 5001 }), undefined);
  assert.equal(parseCacheIdsRequest(['1']), undefined);
});

test('deduplicates and validates excluded pick codes', () => {
  assert.deepEqual(parseExcludedPickCodes(['pc1,pc2', 'pc2', 'bad code', '', 'pc-3']), [
    'pc1',
    'pc2',
    'pc-3',
  ]);
  assert.equal(parseExcludedPickCodes(Array(600).fill('pc1')).length, 1);
});

test('passes range response headers through to the browser', () => {
  const headers = createVideoResponseHeaders(
    new Headers({
      'accept-ranges': 'bytes',
      'content-length': '1024',
      'content-range': 'bytes 0-1023/4096',
      'content-type': 'video/mp4',
    }),
    'video/mp4',
  );

  assert.equal(headers.get('Accept-Ranges'), 'bytes');
  assert.equal(headers.get('Content-Length'), '1024');
  assert.equal(headers.get('Content-Range'), 'bytes 0-1023/4096');
  assert.equal(headers.get('Content-Type'), 'video/mp4');
});

test('defaults to byte ranges when the upstream omits Accept-Ranges', () => {
  const headers = createVideoResponseHeaders(new Headers(), 'video/mp4');

  assert.equal(headers.get('Accept-Ranges'), 'bytes');
  assert.equal(headers.get('Content-Type'), 'video/mp4');
  assert.equal(headers.get('Content-Range'), null);
});
