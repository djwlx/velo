import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FilesAPI } from '../src/libs/pan115/index.js';
import type { HttpClient } from '../src/libs/pan115/index.js';

type RequestCall = {
  input: string;
  init: RequestInit;
  options: unknown;
};

function createHttp(response: Response, calls: RequestCall[]): HttpClient {
  return {
    userAgent: 'test-agent',
    request: async (input: string, init: RequestInit = {}, options = {}) => {
      calls.push({ input, init, options });
      return response;
    },
  } as unknown as HttpClient;
}

test('deletes a single 115 file', async () => {
  const calls: RequestCall[] = [];
  const api = new FilesAPI(createHttp(new Response(JSON.stringify({ state: true })), calls));

  await api.delete({ fileIds: '12345' });

  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.input, 'https://webapi.115.com/rb/delete');
  assert.equal(calls[0]?.init.method, 'POST');
  assert.deepEqual(calls[0]?.options, { withCookie: true });
  const body = calls[0]?.init.body as URLSearchParams;
  assert.equal(body.get('fid[0]'), '12345');
});

test('deletes multiple 115 files in one request', async () => {
  const calls: RequestCall[] = [];
  const api = new FilesAPI(createHttp(new Response(JSON.stringify({ state: true })), calls));

  await api.delete({ fileIds: ['123', '456'] });

  assert.equal(calls.length, 1);
  const body = calls[0]?.init.body as URLSearchParams;
  assert.equal(body.get('fid[0]'), '123');
  assert.equal(body.get('fid[1]'), '456');
});

test('skips the request when no file ids are provided', async () => {
  const calls: RequestCall[] = [];
  const api = new FilesAPI(createHttp(new Response(JSON.stringify({ state: true })), calls));

  await api.delete({ fileIds: [] });

  assert.equal(calls.length, 0);
});

test('throws when 115 rejects the deletion', async () => {
  const calls: RequestCall[] = [];
  const api = new FilesAPI(
    createHttp(
      new Response(JSON.stringify({ state: false, error: 'delete failed', errno: 990001 })),
      calls,
    ),
  );

  await assert.rejects(
    () => api.delete({ fileIds: '123' }),
    /115 delete failed \(error=delete failed, errno=990001\)/,
  );
});
