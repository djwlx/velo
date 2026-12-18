import { test } from 'bun:test';
import assert from 'node:assert/strict';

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

test('uploads a file through 115 init and OSS callback flow', async () => {
  const calls: RequestCall[] = [];
  const responses = [
    new Response(
      JSON.stringify({
        state: true,
        object: 'object-key',
        accessid: 'access-id',
        host: 'https://oss.example.com',
        policy: 'policy-value',
        signature: 'signature-value',
        callback: 'callback-value',
      }),
    ),
    new Response(JSON.stringify({ state: true, code: 0, data: { file_id: '1' } })),
  ];
  const api = new FilesAPI({
    userAgent: 'test-agent',
    request: async (input: string, init: RequestInit = {}, options = {}) => {
      calls.push({ input, init, options });
      const response = responses.shift();
      if (!response) throw new Error('missing response');
      return response;
    },
  } as unknown as HttpClient);

  await api.upload(new Uint8Array([1, 2, 3]), {
    cid: '12345',
    filename: 'image.jpg',
    contentType: 'image/jpeg',
  });

  assert.equal(calls.length, 2);
  assert.equal(calls[0]?.input, 'https://uplb.115.com/3.0/sampleinitupload.php');
  assert.deepEqual(calls[0]?.options, { withCookie: true, timeoutMs: 60_000 });
  const initBody = calls[0]?.init.body as URLSearchParams;
  assert.equal(initBody.get('filename'), 'image.jpg');
  assert.equal(initBody.get('filesize'), '3');
  assert.equal(initBody.get('target'), 'U_1_12345');

  assert.equal(calls[1]?.input, 'https://oss.example.com');
  const uploadBody = calls[1]?.init.body;
  assert.ok(uploadBody instanceof FormData);
  assert.equal(uploadBody.get('key'), 'object-key');
  assert.equal(uploadBody.get('OSSAccessKeyId'), 'access-id');
  assert.equal(uploadBody.get('policy'), 'policy-value');
  assert.equal(uploadBody.get('signature'), 'signature-value');
  assert.equal(uploadBody.get('callback'), 'callback-value');
  const uploaded = uploadBody.get('file');
  assert.ok(uploaded instanceof File);
  assert.equal(uploaded.name, 'image.jpg');
});
