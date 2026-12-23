import { test } from 'bun:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';

import {
  CloudflareImageClient,
  CloudflareImageRequestError,
  CloudflareImageTimeoutError,
  normalizeCloudflareImageBaseUrl,
} from '../src/libs/cloudflare-image/index.js';

type FetchCall = {
  input: string;
  init: RequestInit;
};

type StubResponse = {
  body?: BodyInit | null;
  status?: number;
  contentType?: string;
};

function stubFetchSequence(
  responses: StubResponse[],
  calls: FetchCall[],
): () => void {
  const originalFetch = globalThis.fetch;
  let index = 0;
  globalThis.fetch = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    calls.push({ input: String(input), init });
    const next: StubResponse = responses[index++] ?? responses[responses.length - 1] ?? {};
    const headers: Record<string, string> = {};
    if (next.contentType) headers['Content-Type'] = next.contentType;
    return new Response(next.body ?? null, {
      status: next.status ?? 200,
      headers,
    });
  }) as typeof fetch;
  return () => {
    globalThis.fetch = originalFetch;
  };
}

function stubJson(responseBody: unknown, calls: FetchCall[], status = 200): () => void {
  return stubFetchSequence(
    [{ body: JSON.stringify(responseBody), status, contentType: 'application/json' }],
    calls,
  );
}

function createClient(): CloudflareImageClient {
  return new CloudflareImageClient({
    baseUrl: 'https://img.example.com',
    apiToken: 'test-token',
    webdavUsername: 'dav-user',
    webdavPassword: 'dav-pass',
  });
}

test('normalizes base URL and strips trailing /api', () => {
  assert.equal(
    normalizeCloudflareImageBaseUrl('https://cfbed.sanyue.de/api/'),
    'https://cfbed.sanyue.de',
  );
  assert.equal(
    normalizeCloudflareImageBaseUrl(' https://img.example.com/base/ '),
    'https://img.example.com/base',
  );
  assert.equal(normalizeCloudflareImageBaseUrl('ftp://img.example.com'), null);
  assert.equal(normalizeCloudflareImageBaseUrl('https://user:pass@img.example.com'), null);
});

test('uploads a file with query options and bearer token', async () => {
  const calls: FetchCall[] = [];
  const restore = stubJson(
    [{ src: '/file/a.jpg', publicUrl: 'https://cdn.example.com/a.jpg' }],
    calls,
  );
  try {
    const result = await createClient().upload.upload(
      new File(['abc'], 'photo.jpg', { type: 'image/jpeg' }),
      {
        uploadChannel: 'telegram',
        uploadFolder: 'img/test',
        responseFormat: 'array',
      },
    );
    assert.deepEqual(result, [
      { src: '/file/a.jpg', publicUrl: 'https://cdn.example.com/a.jpg' },
    ]);
  } finally {
    restore();
  }

  const url = new URL(calls[0]?.input ?? '');
  assert.equal(`${url.origin}${url.pathname}`, 'https://img.example.com/upload');
  assert.equal(url.searchParams.get('uploadChannel'), 'telegram');
  assert.equal(url.searchParams.get('uploadFolder'), 'img/test');
  assert.equal(url.searchParams.get('responseFormat'), 'array');
  assert.equal(calls[0]?.init.method, 'POST');
  const headers = new Headers(calls[0]?.init.headers);
  assert.equal(headers.get('Authorization'), 'Bearer test-token');
  const body = calls[0]?.init.body;
  assert.ok(body instanceof FormData);
  const file = body.get('file');
  assert.ok(file instanceof File);
  assert.equal(file.name, 'photo.jpg');
  assert.equal(await file.text(), 'abc');
});

test('supports chunked upload init, chunk, merge and cleanup', async () => {
  const calls: FetchCall[] = [];
  const restore = stubFetchSequence(
    [
      {
        body: JSON.stringify({
          success: true,
          uploadId: 'upload_1',
          sessionInfo: {
            uploadId: 'upload_1',
            originalFileName: 'video.mp4',
            totalChunks: 2,
            uploadChannel: 'telegram',
          },
        }),
        contentType: 'application/json',
      },
      {
        body: JSON.stringify({ success: true, uploadId: 'upload_1', chunkIndex: 0 }),
        contentType: 'application/json',
      },
      {
        body: JSON.stringify([{ src: '/file/video.mp4' }]),
        contentType: 'application/json',
      },
      { body: JSON.stringify({ success: true }), contentType: 'application/json' },
    ],
    calls,
  );
  try {
    const client = createClient();
    const init = await client.upload.initChunkedUpload(
      { originalFileName: 'video.mp4', originalFileType: 'video/mp4', totalChunks: 2 },
      { uploadChannel: 'telegram', expire: '7d' },
    );
    assert.equal(init.uploadId, 'upload_1');
    await client.upload.uploadChunk(
      {
        file: new Uint8Array([1, 2, 3]),
        uploadId: 'upload_1',
        chunkIndex: 0,
        totalChunks: 2,
        originalFileName: 'video.mp4',
        originalFileType: 'video/mp4',
      },
      { uploadChannel: 'telegram', filename: 'part.bin' },
    );
    const merged = await client.upload.mergeChunks(
      {
        uploadId: 'upload_1',
        totalChunks: 2,
        originalFileName: 'video.mp4',
        originalFileType: 'video/mp4',
      },
      { uploadChannel: 'telegram', responseFormat: 'array', uploadFolder: 'videos' },
    );
    assert.deepEqual(merged, [{ src: '/file/video.mp4' }]);
    await client.upload.cleanupChunkedUpload(
      { uploadId: 'upload_1', totalChunks: 2 },
      { uploadChannel: 'telegram' },
    );
  } finally {
    restore();
  }

  const initUrl = new URL(calls[0]?.input ?? '');
  assert.equal(initUrl.searchParams.get('initChunked'), 'true');
  assert.equal(initUrl.searchParams.get('uploadChannel'), 'telegram');
  assert.equal(initUrl.searchParams.get('expire'), '7d');
  const initBody = calls[0]?.init.body;
  assert.ok(initBody instanceof FormData);
  assert.equal(initBody.get('totalChunks'), '2');

  const chunkUrl = new URL(calls[1]?.input ?? '');
  assert.equal(chunkUrl.searchParams.get('chunked'), 'true');
  const chunkBody = calls[1]?.init.body;
  assert.ok(chunkBody instanceof FormData);
  const chunkFile = chunkBody.get('file');
  assert.ok(chunkFile instanceof File);
  assert.equal(chunkFile.name, 'part.bin');
  assert.equal(chunkBody.get('chunkIndex'), '0');

  const mergeUrl = new URL(calls[2]?.input ?? '');
  assert.equal(mergeUrl.searchParams.get('chunked'), 'true');
  assert.equal(mergeUrl.searchParams.get('merge'), 'true');
  assert.equal(mergeUrl.searchParams.get('uploadFolder'), 'videos');

  const cleanupUrl = new URL(calls[3]?.input ?? '');
  assert.equal(cleanupUrl.searchParams.get('cleanup'), 'true');
  assert.equal(cleanupUrl.searchParams.get('uploadId'), 'upload_1');
  assert.equal(cleanupUrl.searchParams.get('totalChunks'), '2');
});

test('supports HuggingFace direct upload endpoints', async () => {
  const calls: FetchCall[] = [];
  const restore = stubFetchSequence(
    [
      {
        body: JSON.stringify({
          success: true,
          fullId: 'videos/large.mp4',
          filePath: 'videos/hash_large.mp4',
          channelName: 'my-hf',
          repo: 'user/repo',
          needsLfs: true,
          alreadyExists: false,
        }),
        contentType: 'application/json',
      },
      {
        body: JSON.stringify({
          success: true,
          src: '/file/videos/large.mp4',
          fullId: 'videos/large.mp4',
        }),
        contentType: 'application/json',
      },
    ],
    calls,
  );
  try {
    const client = createClient();
    const uploadUrl = await client.upload.getHuggingFaceUploadUrl(
      {
        fileName: 'large.mp4',
        fileType: 'video/mp4',
        fileSize: 1024,
        sha256: 'abc',
        fileSample: 'AAAA',
        channelName: 'my-hf',
      },
      { expire: '7d' },
    );
    assert.equal(uploadUrl.filePath, 'videos/hash_large.mp4');
    await client.upload.commitHuggingFaceUpload(
      {
        fullId: 'videos/large.mp4',
        filePath: 'videos/hash_large.mp4',
        sha256: 'abc',
        fileSize: 1024,
      },
      { expire: '7d' },
    );
  } finally {
    restore();
  }

  assert.equal(
    calls[0]?.input,
    'https://img.example.com/upload/huggingface/getUploadUrl?expire=7d',
  );
  assert.equal(
    calls[1]?.input,
    'https://img.example.com/upload/huggingface/commitUpload?expire=7d',
  );
  const headers = new Headers(calls[0]?.init.headers);
  assert.equal(headers.get('Authorization'), 'Bearer test-token');
  assert.equal(headers.get('Content-Type'), 'application/json');
  assert.deepEqual(JSON.parse(String(calls[0]?.init.body)), {
    fileName: 'large.mp4',
    fileType: 'video/mp4',
    fileSize: 1024,
    sha256: 'abc',
    fileSample: 'AAAA',
    channelName: 'my-hf',
  });
});

test('reads files with encoded paths, image query and range headers', async () => {
  const calls: FetchCall[] = [];
  const restore = stubFetchSequence(
    [
      { body: 'image-bytes', contentType: 'image/jpeg' },
      { body: null, contentType: 'image/jpeg' },
    ],
    calls,
  );
  try {
    const client = createClient();
    const blob = await client.files.get(
      'album/2026/图 片.jpg',
      { width: 640, height: 480, fit: 'cover', fallback: 'original' },
      { range: 'bytes=0-99', referer: 'https://ref.example.com' },
    );
    assert.equal(await blob.text(), 'image-bytes');
    await client.files.head('album/2026/pic.jpg');
  } finally {
    restore();
  }

  assert.equal(
    calls[0]?.input,
    'https://img.example.com/file/album/2026/%E5%9B%BE%20%E7%89%87.jpg?width=640&height=480&fit=cover&fallback=original',
  );
  const headers = new Headers(calls[0]?.init.headers);
  assert.equal(headers.get('Range'), 'bytes=0-99');
  assert.equal(headers.get('Referer'), 'https://ref.example.com');
  assert.equal(calls[0]?.init.method, 'GET');
  assert.equal(calls[1]?.input, 'https://img.example.com/file/album/2026/pic.jpg');
  assert.equal(calls[1]?.init.method, 'HEAD');
});

test('supports delete and move endpoints', async () => {
  const calls: FetchCall[] = [];
  const restore = stubFetchSequence(
    [
      {
        body: JSON.stringify({ success: true, fileId: 'folder/图.jpg', existed: true }),
        contentType: 'application/json',
      },
      {
        body: JSON.stringify({ success: true, deleted: [], failed: [] }),
        contentType: 'application/json',
      },
      {
        body: JSON.stringify({ success: true, deleted: [], failed: [] }),
        contentType: 'application/json',
      },
      {
        body: JSON.stringify({
          fileId: 'photos/a.jpg',
          newFileId: 'archive/a.jpg',
          success: true,
        }),
        contentType: 'application/json',
      },
      { body: JSON.stringify({ success: true }), contentType: 'application/json' },
      { body: JSON.stringify({ success: true }), contentType: 'application/json' },
    ],
    calls,
  );
  try {
    const client = createClient();
    await client.delete.deleteFile('folder/图.jpg');
    await client.delete.deleteFolder('folder/图', { cursor: 'next/1' });
    await client.delete.deleteBatch({ fileIds: ['a.jpg'], paged: true });
    await client.move.moveFile('photos/a.jpg', 'archive');
    await client.move.moveFolder('photos/trip', 'archive', { cursor: 'c1' });
    await client.move.moveBatch({ folder: 'photos/trip', dist: 'archive', paged: true });
  } finally {
    restore();
  }

  assert.equal(
    calls[0]?.input,
    'https://img.example.com/api/manage/delete/folder/%E5%9B%BE.jpg',
  );
  const folderDeleteUrl = new URL(calls[1]?.input ?? '');
  assert.equal(folderDeleteUrl.searchParams.get('folder'), 'true');
  assert.equal(folderDeleteUrl.searchParams.get('cursor'), 'next/1');
  assert.equal(calls[2]?.init.method, 'POST');
  assert.deepEqual(JSON.parse(String(calls[2]?.init.body)), {
    fileIds: ['a.jpg'],
    paged: true,
  });
  const moveFileUrl = new URL(calls[3]?.input ?? '');
  assert.equal(moveFileUrl.pathname, '/api/manage/move/photos/a.jpg');
  assert.equal(moveFileUrl.searchParams.get('dist'), 'archive');
  const moveFolderUrl = new URL(calls[4]?.input ?? '');
  assert.equal(moveFolderUrl.searchParams.get('folder'), 'true');
  assert.equal(moveFolderUrl.searchParams.get('cursor'), 'c1');
  assert.equal(calls[5]?.input, 'https://img.example.com/api/manage/batch/move');
  assert.deepEqual(JSON.parse(String(calls[5]?.init.body)), {
    folder: 'photos/trip',
    dist: 'archive',
    paged: true,
  });
});

test('supports list queries and maintenance actions', async () => {
  const calls: FetchCall[] = [];
  const restore = stubFetchSequence(
    [
      {
        body: JSON.stringify({
          files: [],
          directories: [],
          totalCount: 0,
          returnedCount: 0,
          indexLastUpdated: '1',
          isIndexedResponse: true,
        }),
        contentType: 'application/json',
      },
      {
        body: JSON.stringify({ sum: 3, indexLastUpdated: '1' }),
        contentType: 'application/json',
      },
      { body: JSON.stringify({ totalFiles: 3 }), contentType: 'application/json' },
      { body: JSON.stringify({ success: true }), contentType: 'application/json' },
    ],
    calls,
  );
  try {
    const client = createClient();
    const list = await client.list.list({ search: 'cat', count: 20, fileType: 'image' });
    assert.equal(list.totalCount, 0);
    const sum = await client.list.sum({ dir: 'photos' });
    assert.equal(sum.sum, 3);
    const info = await client.list.getIndexInfo();
    assert.equal(info.totalFiles, 3);
    await client.list.rebuildIndex();
  } finally {
    restore();
  }

  const listUrl = new URL(calls[0]?.input ?? '');
  assert.equal(listUrl.pathname, '/api/manage/list');
  assert.equal(listUrl.searchParams.get('search'), 'cat');
  assert.equal(listUrl.searchParams.get('fileType'), 'image');
  const sumUrl = new URL(calls[1]?.input ?? '');
  assert.equal(sumUrl.searchParams.get('count'), '-1');
  assert.equal(sumUrl.searchParams.get('sum'), 'true');
  assert.equal(sumUrl.searchParams.get('dir'), 'photos');
  const infoUrl = new URL(calls[2]?.input ?? '');
  assert.equal(infoUrl.searchParams.get('action'), 'info');
  const rebuildUrl = new URL(calls[3]?.input ?? '');
  assert.equal(rebuildUrl.searchParams.get('action'), 'rebuild');
});

test('supports random image endpoints', async () => {
  const calls: FetchCall[] = [];
  const restore = stubFetchSequence(
    [
      { body: JSON.stringify({ url: '/file/a.jpg' }), contentType: 'application/json' },
      { body: '/file/b.jpg', contentType: 'text/plain' },
      { body: 'image-data', contentType: 'image/jpeg' },
      {
        body: JSON.stringify({ url: 'https://img.example.com/file/c.jpg' }),
        contentType: 'application/json',
      },
    ],
    calls,
  );
  try {
    const client = createClient();
    const picked = await client.random.get({ orientation: 'landscape' });
    assert.equal(picked.url, '/file/a.jpg');
    const path = await client.random.getText({ dir: 'wallpapers' });
    assert.equal(path, '/file/b.jpg');
    const image = await client.random.getImage({ orientation: 'portrait' });
    assert.equal(await image.text(), 'image-data');
    const response = await client.random.request({ type: 'url' });
    assert.deepEqual(await response.json(), {
      url: 'https://img.example.com/file/c.jpg',
    });
  } finally {
    restore();
  }

  const firstUrl = new URL(calls[0]?.input ?? '');
  assert.equal(firstUrl.pathname, '/random');
  assert.equal(firstUrl.searchParams.get('form'), 'json');
  assert.equal(firstUrl.searchParams.get('orientation'), 'landscape');
  const textUrl = new URL(calls[1]?.input ?? '');
  assert.equal(textUrl.searchParams.get('form'), 'text');
  assert.equal(textUrl.searchParams.get('dir'), 'wallpapers');
  const imageUrl = new URL(calls[2]?.input ?? '');
  assert.equal(imageUrl.searchParams.get('type'), 'img');
  const rawUrl = new URL(calls[3]?.input ?? '');
  assert.equal(rawUrl.searchParams.get('type'), 'url');
});

test('supports token management and channel list', async () => {
  const calls: FetchCall[] = [];
  const restore = stubFetchSequence(
    [
      {
        body: JSON.stringify({ tokens: [] }),
        contentType: 'application/json',
      },
      {
        body: JSON.stringify({
          id: 'token-1',
          name: 'upload',
          token: 'imgbed_secret',
          owner: 'admin',
          permissions: ['upload'],
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
          expiresAt: null,
          autoDelete: false,
        }),
        contentType: 'application/json',
      },
      {
        body: JSON.stringify({ success: true, message: 'ok' }),
        contentType: 'application/json',
      },
      {
        body: JSON.stringify({ success: true, message: 'deleted' }),
        contentType: 'application/json',
      },
      {
        body: JSON.stringify({ telegram: [{ name: 'default', type: 'TelegramNew' }] }),
        contentType: 'application/json',
      },
    ],
    calls,
  );
  try {
    const client = createClient();
    const listed = await client.tokens.list();
    assert.deepEqual(listed.tokens, []);
    const created = await client.tokens.create({
      name: 'upload',
      permissions: ['upload'],
      owner: 'admin',
    });
    assert.equal(created.token, 'imgbed_secret');
    await client.tokens.update({ tokenId: 'token-1', permissions: ['upload', 'list'] });
    await client.tokens.delete('token-1');
    await client.channels.list({ includeDisabled: true });
  } finally {
    restore();
  }

  assert.equal(calls[0]?.input, 'https://img.example.com/api/manage/apiTokens');
  assert.equal(calls[0]?.init.method, 'GET');
  assert.equal(calls[1]?.init.method, 'POST');
  assert.deepEqual(JSON.parse(String(calls[1]?.init.body)), {
    name: 'upload',
    permissions: ['upload'],
    owner: 'admin',
  });
  assert.equal(calls[2]?.init.method, 'PUT');
  assert.equal(calls[3]?.init.method, 'DELETE');
  assert.equal(calls[3]?.input, 'https://img.example.com/api/manage/apiTokens?id=token-1');
  assert.equal(calls[4]?.input, 'https://img.example.com/api/channels?includeDisabled=true');
});

test('supports WebDAV methods with Basic Auth', async () => {
  const calls: FetchCall[] = [];
  const restore = stubFetchSequence(
    [
      { status: 200 },
      { status: 207, body: '<multistatus/>', contentType: 'application/xml' },
      { status: 200, body: 'file-data', contentType: 'text/plain' },
      { status: 201 },
      { status: 201 },
      { status: 201 },
      { status: 204 },
    ],
    calls,
  );
  try {
    const client = createClient();
    await client.webdav.options();
    const propfind = await client.webdav.propfind('folder', {
      depth: '1',
      body: '<propfind/>',
    });
    assert.equal(await propfind.text(), '<multistatus/>');
    await client.webdav.get('folder/a.txt');
    await client.webdav.put('folder/b.txt', new Blob(['hello'], { type: 'text/plain' }));
    await client.webdav.move('folder/b.txt', 'archive/b.txt', { overwrite: false });
    await client.webdav.mkcol('archive');
    await client.webdav.delete('archive/b.txt');
  } finally {
    restore();
  }

  const expectedAuth = `Basic ${Buffer.from('dav-user:dav-pass').toString('base64')}`;
  assert.equal(calls[0]?.input, 'https://img.example.com/dav/');
  assert.equal(calls[0]?.init.method, 'OPTIONS');
  assert.equal(new Headers(calls[0]?.init.headers).get('Authorization'), expectedAuth);

  assert.equal(calls[1]?.input, 'https://img.example.com/dav/folder');
  assert.equal(calls[1]?.init.method, 'PROPFIND');
  const propfindHeaders = new Headers(calls[1]?.init.headers);
  assert.equal(propfindHeaders.get('Depth'), '1');
  assert.equal(propfindHeaders.get('Content-Type'), 'application/xml; charset=utf-8');

  assert.equal(calls[2]?.init.method, 'GET');
  assert.equal(calls[3]?.init.method, 'PUT');
  const putHeaders = new Headers(calls[3]?.init.headers);
  assert.equal(putHeaders.get('Content-Type'), 'text/plain');
  assert.equal(calls[4]?.init.method, 'MOVE');
  const moveHeaders = new Headers(calls[4]?.init.headers);
  assert.equal(moveHeaders.get('Destination'), 'https://img.example.com/dav/archive/b.txt');
  assert.equal(moveHeaders.get('Overwrite'), 'F');
  assert.equal(calls[5]?.init.method, 'MKCOL');
  assert.equal(calls[6]?.init.method, 'DELETE');
});

test('uploader uses the configured folder and randomly selected small channel for small files', async () => {
  const calls: FetchCall[] = [];
  const restore = stubJson(
    [{ src: '/file/img/test/a.jpg', publicUrl: 'https://cdn.example.com/a.jpg' }],
    calls,
  );
  const originalRandom = Math.random;
  Math.random = () => 0.75;
  try {
    const client = new CloudflareImageClient({
      baseUrl: 'https://img.example.com',
      apiToken: 'test-token',
      upload: {
        uploadFolder: 'img/test',
        smallChannelNames: ['small-a', 'small-b'],
        largeChannelName: 'large-channel',
        largeChannelType: 'cfr2',
        uploadThread: 2,
      },
    });
    const result = await client.uploader.put(
      new File(['abc'], 'a.jpg', { type: 'image/jpeg' }),
    );
    assert.equal(result.mode, 'standard');
    assert.equal(result.path, 'img/test/a.jpg');
    assert.equal(result.publicUrl, 'https://cdn.example.com/a.jpg');
    assert.equal(result.size, 3);
  } finally {
    Math.random = originalRandom;
    restore();
  }

  const url = new URL(calls[0]?.input ?? '');
  assert.equal(url.pathname, '/upload');
  assert.equal(url.searchParams.get('channelName'), 'small-b');
  assert.equal(url.searchParams.get('uploadFolder'), 'img/test');
  assert.equal(url.searchParams.get('returnFormat'), 'default');
  assert.equal(url.searchParams.get('responseFormat'), 'array');
  assert.equal(url.searchParams.get('autoRetry'), 'true');
});

test('uploader chunks large files for telegram/cfr2/s3/discord channels', async () => {
  const calls: FetchCall[] = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const value = String(input);
    calls.push({ input: value, init });
    const url = new URL(value);
    if (url.searchParams.get('initChunked') === 'true') {
      return new Response(
        JSON.stringify({
          success: true,
          uploadId: 'upload_1',
          sessionInfo: {
            uploadId: 'upload_1',
            originalFileName: 'big.bin',
            totalChunks: 5,
            uploadChannel: 'cfr2',
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    if (url.searchParams.get('merge') === 'true') {
      return new Response(JSON.stringify([{ src: '/file/videos/big.bin' }]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.searchParams.get('chunked') === 'true') {
      return new Response(
        JSON.stringify({ success: true, uploadId: 'upload_1', chunkIndex: 0 }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    throw new Error(`unexpected upload request: ${value}`);
  }) as typeof fetch;

  try {
    const client = new CloudflareImageClient({
      baseUrl: 'https://img.example.com',
      apiToken: 'test-token',
      upload: {
        uploadFolder: '/img/large/',
        smallChannelNames: ['small-channel'],
        largeChannelName: 'large-channel',
        largeChannelType: 'cfr2',
        uploadThread: 2,
      },
    });
    const result = await client.uploader.put(
      new Uint8Array(20 * 1024 * 1024 + 1),
      { filename: 'big.bin', contentType: 'application/octet-stream' },
    );
    assert.equal(result.mode, 'chunked');
    assert.equal(result.path, 'videos/big.bin');
    assert.equal(result.size, 20 * 1024 * 1024 + 1);
  } finally {
    globalThis.fetch = originalFetch;
  }

  const urls = calls.map((call) => new URL(call.input));
  const initUrl = urls.find((url) => url.searchParams.get('initChunked') === 'true');
  assert.ok(initUrl);
  assert.equal(initUrl.searchParams.get('uploadChannel'), 'cfr2');
  assert.equal(initUrl.searchParams.get('channelName'), 'large-channel');

  const chunkUrls = urls.filter(
    (url) => url.searchParams.get('chunked') === 'true' && url.searchParams.get('merge') !== 'true',
  );
  assert.equal(chunkUrls.length, 5);
  assert.ok(chunkUrls.every((url) => url.searchParams.get('channelName') === 'large-channel'));

  const mergeUrl = urls.find((url) => url.searchParams.get('merge') === 'true');
  assert.ok(mergeUrl);
  assert.equal(mergeUrl.searchParams.get('uploadFolder'), 'img/large');
  assert.equal(mergeUrl.searchParams.get('uploadChannel'), 'cfr2');
});

test('uploader uses HuggingFace direct upload for large files', async () => {
  const calls: FetchCall[] = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const value = String(input);
    calls.push({ input: value, init });
    const url = new URL(value);
    if (url.pathname === '/upload/huggingface/getUploadUrl') {
      return new Response(
        JSON.stringify({
          success: true,
          fullId: 'videos/big.bin',
          filePath: 'videos/hash_big.bin',
          channelName: 'large-channel',
          repo: 'user/repo',
          needsLfs: true,
          alreadyExists: false,
          oid: 'a'.repeat(64),
          uploadAction: {
            href: 'https://hf.example.com/upload/big',
            header: { Authorization: 'Bearer hf-token' },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    if (url.hostname === 'hf.example.com') {
      return new Response(null, { status: 200 });
    }
    if (url.pathname === '/upload/huggingface/commitUpload') {
      return new Response(
        JSON.stringify({
          success: true,
          src: '/file/videos/big.bin',
          publicUrl: 'https://cdn.example.com/big.bin',
          fullId: 'videos/big.bin',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    throw new Error(`unexpected HuggingFace request: ${value}`);
  }) as typeof fetch;

  try {
    const client = new CloudflareImageClient({
      baseUrl: 'https://img.example.com',
      apiToken: 'test-token',
      upload: {
        uploadFolder: 'videos',
        smallChannelNames: ['small-channel'],
        largeChannelName: 'large-channel',
        largeChannelType: 'huggingface',
        uploadThread: 2,
      },
    });
    const result = await client.uploader.put(
      new Uint8Array(20 * 1024 * 1024),
      { filename: 'big.bin', contentType: 'video/mp4' },
    );
    assert.equal(result.mode, 'huggingface');
    assert.equal(result.path, 'videos/big.bin');
    assert.equal(result.publicUrl, 'https://cdn.example.com/big.bin');
  } finally {
    globalThis.fetch = originalFetch;
  }

  const getUrlCall = calls.find((call) =>
    call.input.startsWith('https://img.example.com/upload/huggingface/getUploadUrl'),
  );
  assert.ok(getUrlCall);
  const getUrlBody = JSON.parse(String(getUrlCall.init.body)) as Record<string, unknown>;
  assert.equal(getUrlBody.fileName, 'big.bin');
  assert.equal(getUrlBody.fileType, 'video/mp4');
  assert.equal(getUrlBody.fileSize, 20 * 1024 * 1024);
  assert.equal(getUrlBody.channelName, 'large-channel');
  assert.equal(getUrlBody.uploadFolder, 'videos');
  assert.match(String(getUrlBody.sha256), /^[0-9a-f]{64}$/);
  assert.equal(typeof getUrlBody.fileSample, 'string');
  assert.ok(String(getUrlBody.fileSample).length > 0);

  const putCall = calls.find((call) => call.input === 'https://hf.example.com/upload/big');
  assert.ok(putCall);
  assert.equal(putCall.init.method, 'PUT');
  assert.equal(new Headers(putCall.init.headers).get('Authorization'), 'Bearer hf-token');
});

test('throws request errors with status and server code', async () => {
  const calls: FetchCall[] = [];
  const restore = stubJson({ error: '权限不足', code: 'FORBIDDEN' }, calls, 403);
  try {
    await assert.rejects(
      () => createClient().list.list(),
      (error: unknown) => {
        assert.ok(error instanceof CloudflareImageRequestError);
        assert.equal(error.status, 403);
        assert.equal(error.code, 'FORBIDDEN');
        assert.match(error.message, /权限不足/);
        return true;
      },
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
      () => createClient().list.list({}, { timeoutMs: 5 }),
      (error: unknown) => {
        assert.ok(error instanceof CloudflareImageTimeoutError);
        assert.equal(error.message, 'Cloudflare Image request timed out');
        return true;
      },
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('requires WebDAV credentials before sending requests', async () => {
  const client = new CloudflareImageClient({ baseUrl: 'https://img.example.com' });
  await assert.rejects(
    () => client.webdav.options(),
    /WebDAV credentials are required/,
  );
});
