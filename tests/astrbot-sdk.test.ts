import { test } from 'bun:test';
import assert from 'node:assert/strict';

import { AstrBotClient, AstrBotTimeoutError } from '../src/libs/astrbot/index.js';

type FetchCall = {
  input: string;
  init: RequestInit;
};

function stubFetch(responseBody: unknown, calls: FetchCall[], responseStatus = 200): () => void {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    calls.push({ input: String(input), init });
    return new Response(JSON.stringify(responseBody), {
      status: responseStatus,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;
  return () => {
    globalThis.fetch = originalFetch;
  };
}

function stubRawFetch(createResponse: () => Response, calls: FetchCall[]): () => void {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    calls.push({ input: String(input), init });
    return createResponse();
  }) as typeof fetch;
  return () => {
    globalThis.fetch = originalFetch;
  };
}

function createClient(): AstrBotClient {
  return new AstrBotClient({ baseUrl: 'http://localhost:6185', apiKey: 'test-key' });
}

test('sends an IM message to a UMO', async () => {
  const calls: FetchCall[] = [];
  const restore = stubFetch({ status: 'ok', data: null }, calls);
  try {
    await createClient().im.sendMessage({
      umo: 'webchat:FriendMessage:test',
      message: [
        { type: 'plain', text: 'hello' },
        { type: 'file', attachment_id: 'attachment-1' },
      ],
    });
  } finally {
    restore();
  }

  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.input, 'http://localhost:6185/api/v1/im/messages');
  assert.equal(calls[0]?.init.method, 'POST');
  const headers = new Headers(calls[0]?.init.headers);
  assert.equal(headers.get('X-API-Key'), 'test-key');
  assert.equal(headers.get('Content-Type'), 'application/json');
  assert.deepEqual(JSON.parse(String(calls[0]?.init.body)), {
    umo: 'webchat:FriendMessage:test',
    message: [
      { type: 'plain', text: 'hello' },
      { type: 'file', attachment_id: 'attachment-1' },
    ],
  });
});

test('uploads a file as multipart form data', async () => {
  const calls: FetchCall[] = [];
  const restore = stubFetch(
    {
      status: 'ok',
      data: { attachment_id: 'attachment-1', filename: 'hello.txt', type: 'file' },
    },
    calls,
  );
  try {
    const attachment = await createClient().files.upload(new Blob(['hello']), {
      filename: 'hello.txt',
      contentType: 'text/plain',
    });
    assert.equal(attachment.attachment_id, 'attachment-1');
  } finally {
    restore();
  }

  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.input, 'http://localhost:6185/api/v1/files');
  assert.equal(calls[0]?.init.method, 'POST');
  const headers = new Headers(calls[0]?.init.headers);
  assert.equal(headers.get('X-API-Key'), 'test-key');
  assert.equal(headers.has('Content-Type'), false);
  const body = calls[0]?.init.body;
  assert.ok(body instanceof FormData);
  const file = body.get('file');
  assert.ok(file instanceof File);
  assert.equal(file.name, 'hello.txt');
  assert.ok(file.type.startsWith('text/plain'));
  assert.equal(await file.text(), 'hello');
});

test('throws the AstrBot error message when a request fails', async () => {
  const calls: FetchCall[] = [];
  const restore = stubFetch({ status: 'error', message: 'Insufficient API key scope' }, calls, 403);
  try {
    await assert.rejects(
      () => createClient().im.sendMessage({ umo: 'test:umo', message: 'hello' }),
      /Insufficient API key scope/,
    );
  } finally {
    restore();
  }
});

test('throws a timeout error when a request exceeds its timeout', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = ((_input: RequestInfo | URL, init: RequestInit = {}) => {
    return new Promise((_resolve, reject) => {
      init.signal?.addEventListener('abort', () =>
        reject(new DOMException('The operation was aborted.', 'AbortError')),
      );
    });
  }) as typeof fetch;
  try {
    await assert.rejects(
      () => createClient().im.sendMessage({ umo: 'test:umo', message: 'hello' }, { timeoutMs: 5 }),
      (error: unknown) => {
        assert.ok(error instanceof AstrBotTimeoutError);
        assert.equal(error.message, 'AstrBot request timed out');
        return true;
      },
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('does not report an external abort as a timeout', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = ((_input: RequestInfo | URL, init: RequestInit = {}) => {
    return new Promise((_resolve, reject) => {
      init.signal?.addEventListener('abort', () =>
        reject(new DOMException('The operation was aborted.', 'AbortError')),
      );
    });
  }) as typeof fetch;
  const controller = new AbortController();
  try {
    const request = createClient().im.sendMessage(
      { umo: 'test:umo', message: 'hello' },
      { signal: controller.signal, timeoutMs: 1000 },
    );
    controller.abort();
    await assert.rejects(
      () => request,
      (error: unknown) => {
        assert.ok(!(error instanceof AstrBotTimeoutError));
        return true;
      },
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('encodes path segments and serializes query parameters', async () => {
  const calls: FetchCall[] = [];
  const restore = stubFetch({ status: 'ok', data: { session_id: 'session/1' } }, calls);
  try {
    const result = await createClient().chat.getChatSession('session/1', {
      page: 2,
      page_size: 10,
    });
    assert.deepEqual(result, { session_id: 'session/1' });
  } finally {
    restore();
  }

  assert.equal(
    calls[0]?.input,
    'http://localhost:6185/api/v1/chat/sessions/session%2F1?page=2&page_size=10',
  );
  assert.equal(calls[0]?.init.method, 'GET');
});

test('downloads binary attachment content', async () => {
  const calls: FetchCall[] = [];
  const restore = stubRawFetch(
    () =>
      new Response('binary-content', {
        status: 200,
        headers: { 'Content-Type': 'application/octet-stream' },
      }),
    calls,
  );
  try {
    const blob = await createClient().files.downloadAttachment('attachment-1');
    assert.equal(blob.type, 'application/octet-stream');
    assert.equal(await blob.text(), 'binary-content');
  } finally {
    restore();
  }

  assert.equal(calls[0]?.input, 'http://localhost:6185/api/v1/files/attachment-1/content');
});

test('returns plain text responses as strings', async () => {
  const calls: FetchCall[] = [];
  const restore = stubRawFetch(
    () => new Response('# README', { status: 200, headers: { 'Content-Type': 'text/plain' } }),
    calls,
  );
  try {
    const content = await createClient().plugins.getPluginReadme('plugin-1');
    assert.equal(content, '# README');
  } finally {
    restore();
  }
});

test('builds an authenticated chat WebSocket URL', () => {
  const url = new URL(createClient().chat.openChatWebSocket());
  assert.equal(url.protocol, 'ws:');
  assert.equal(url.pathname, '/api/v1/chat/ws');
  assert.equal(url.searchParams.get('api_key'), 'test-key');
});

test('uploads multiple files through generated multipart APIs', async () => {
  const calls: FetchCall[] = [];
  const restore = stubFetch({ status: 'ok', data: { uploaded: true } }, calls);
  try {
    await createClient().skills.uploadSkill({
      file: new File(['archive'], 'skill.zip', { type: 'application/zip' }),
      overwrite: true,
    });
  } finally {
    restore();
  }

  assert.equal(calls[0]?.input, 'http://localhost:6185/api/v1/skills');
  const body = calls[0]?.init.body;
  assert.ok(body instanceof FormData);
  const file = body.get('file');
  assert.ok(file instanceof File);
  assert.equal(file.name, 'skill.zip');
  assert.equal(body.get('overwrite'), 'true');
});

test('returns raw responses for SSE chat endpoints', async () => {
  const calls: FetchCall[] = [];
  const restore = stubRawFetch(
    () =>
      new Response('data: hello\n\n', {
        status: 200,
        headers: { 'Content-Type': 'text/event-stream' },
      }),
    calls,
  );
  try {
    const response = await createClient().chat.resumeChatRun('run-1');
    assert.equal(await response.text(), 'data: hello\n\n');
  } finally {
    restore();
  }
  assert.equal(calls[0]?.input, 'http://localhost:6185/api/v1/chat/runs/run-1/stream');
});
