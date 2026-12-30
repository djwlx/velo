import { test } from 'bun:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { createCipheriv, createHash } from 'node:crypto';

import sharp from 'sharp';

import { ConfigKey } from '../src/modules/config/types.js';
import { validateMangaConfigValue } from '../src/modules/config/utils/manga.js';
import {
  EhentaiClient,
  parseEhentaiId,
  parseEhentaiSearchHtml,
} from '../src/modules/manga/providers/ehentai.js';
import {
  computeJmScrambleSegments,
  descrambleJmImage,
  JmcomicClient,
} from '../src/modules/manga/providers/jmcomic.js';
import { createPicacgSignature, PicacgClient } from '../src/modules/manga/providers/picacg.js';
import { createCbz } from '../src/modules/manga/utils/cbz.js';
import {
  buildMangaProxyImageUrl,
  isSafeMangaProxyImageUrl,
} from '../src/modules/manga/utils/proxy.js';

type FetchCall = { input: string; init: RequestInit };
type StubResponse = { body?: BodyInit | null; status?: number; contentType?: string };

function stubFetchSequence(responses: StubResponse[], calls: FetchCall[]): () => void {
  const originalFetch = globalThis.fetch;
  let index = 0;
  globalThis.fetch = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    calls.push({ input: String(input), init });
    const next = responses[index++] ?? responses[responses.length - 1] ?? {};
    const headers: Record<string, string> = {};
    if (next.contentType) headers['Content-Type'] = next.contentType;
    return new Response(next.body ?? null, { status: next.status ?? 200, headers });
  }) as typeof fetch;
  return () => {
    globalThis.fetch = originalFetch;
  };
}

function headerValue(init: RequestInit, name: string): string | null {
  return new Headers(init.headers).get(name);
}

test('validates manga provider config values', () => {
  assert.equal(
    validateMangaConfigValue(ConfigKey.ehentaiBaseUrl, 'https://exhentai.org'),
    undefined,
  );
  assert.equal(
    validateMangaConfigValue(ConfigKey.ehentaiBaseUrl, 'ftp://example.com'),
    'invalidMangaProviderConfig',
  );
  assert.equal(
    validateMangaConfigValue(ConfigKey.jmcomicBaseUrl, 'https://www.cdnbtd.net/'),
    undefined,
  );
  assert.equal(
    validateMangaConfigValue(ConfigKey.picacgPassword, 'a\nb'),
    'invalidMangaProviderConfig',
  );
  assert.equal(validateMangaConfigValue(ConfigKey.jmcomicUsername, 'user-name'), undefined);
  assert.equal(
    validateMangaConfigValue(ConfigKey.jmcomicPassword, 'a\nb'),
    'invalidMangaProviderConfig',
  );
  assert.equal(validateMangaConfigValue(ConfigKey.ehentaiCookie, ''), undefined);
  for (const key of [
    ConfigKey.picacgLocalProxy,
    ConfigKey.ehentaiLocalProxy,
    ConfigKey.jmcomicLocalProxy,
  ]) {
    assert.equal(validateMangaConfigValue(key, 'true'), undefined);
    assert.equal(validateMangaConfigValue(key, 'false'), undefined);
    assert.equal(validateMangaConfigValue(key, ''), undefined);
    assert.equal(validateMangaConfigValue(key, 'yes'), 'invalidMangaProviderConfig');
  }
});

test('creates store-mode CBZ archives with local and central headers', () => {
  const first = new TextEncoder().encode('page-1');
  const second = new TextEncoder().encode('<ComicInfo />');
  const archive = Buffer.from(
    createCbz([
      { name: '0001.webp', data: first },
      { name: 'ComicInfo.xml', data: second },
    ]),
  );
  assert.equal(archive.readUInt32LE(0), 0x04034b50);
  const centralOffset = archive.readUInt32LE(archive.length - 6);
  assert.equal(archive.readUInt32LE(centralOffset), 0x02014b50);
  const eocdOffset = archive.length - 22;
  assert.equal(archive.readUInt32LE(eocdOffset), 0x06054b50);
  assert.equal(archive.readUInt16LE(eocdOffset + 10), 2);
  assert.ok(archive.includes(Buffer.from('0001.webp')));
  assert.ok(archive.includes(Buffer.from('ComicInfo.xml')));
  assert.ok(archive.includes(Buffer.from('page-1')));
});

test('builds safe local proxy image URLs for manga assets', () => {
  const proxied = buildMangaProxyImageUrl('ehentai', 'https://ehgt.org/cover.webp');
  const parsed = new URL(proxied, 'https://velo.example');
  assert.equal(parsed.pathname, '/api/manga/image');
  assert.equal(parsed.searchParams.get('provider'), 'ehentai');
  assert.equal(parsed.searchParams.get('url'), 'https://ehgt.org/cover.webp');

  assert.equal(isSafeMangaProxyImageUrl('https://ehgt.org/cover.webp'), true);
  assert.equal(isSafeMangaProxyImageUrl('http://storage.example/thumb.jpg'), true);
  assert.equal(isSafeMangaProxyImageUrl('ftp://ehgt.org/cover.webp'), false);
  assert.equal(isSafeMangaProxyImageUrl('http://localhost/image.jpg'), false);
  assert.equal(isSafeMangaProxyImageUrl('http://127.0.0.1/image.jpg'), false);
  assert.equal(isSafeMangaProxyImageUrl('http://192.168.1.2/image.jpg'), false);
  assert.equal(isSafeMangaProxyImageUrl('https://user:pass@ehgt.org/cover.webp'), false);
  assert.equal(isSafeMangaProxyImageUrl('https://ehgt.org:8080/cover.webp'), false);
});

test('PicACG signs requests, caches token, and maps search/chapters/pages', async () => {
  const calls: FetchCall[] = [];
  const restore = stubFetchSequence(
    [
      {
        body: JSON.stringify({ code: 200, data: { token: 'token-abc' } }),
        contentType: 'application/json',
      },
      {
        body: JSON.stringify({
          code: 200,
          data: {
            comics: {
              docs: [
                {
                  _id: '5821859b5f6b9a4f93dbf6e9',
                  title: 'Test Comic',
                  author: 'Author A',
                  tags: ['tag1'],
                  categories: ['Category'],
                  epsCount: 3,
                  pagesCount: 12,
                  thumb: { fileServer: 'https://storage.example', path: 'thumb.jpg' },
                },
              ],
              page: 1,
              pages: 3,
              total: 25,
            },
          },
        }),
        contentType: 'application/json',
      },
      {
        body: JSON.stringify({
          code: 200,
          data: {
            eps: {
              docs: [
                { order: 2, title: 'Second', updated_at: '2026-01-02' },
                { order: 1, title: 'First', updated_at: '2026-01-01' },
              ],
              pages: 1,
            },
          },
        }),
        contentType: 'application/json',
      },
      {
        body: JSON.stringify({
          code: 200,
          data: {
            pages: {
              docs: [
                { media: { fileServer: 'https://storage.example', path: 'p1.jpg' } },
                { media: { fileServer: 'https://storage.example', path: 'p2.jpg' } },
              ],
              pages: 1,
            },
          },
        }),
        contentType: 'application/json',
      },
    ],
    calls,
  );

  try {
    const client = new PicacgClient({
      email: 'unique-test-user@example.com',
      password: 'password-1',
    });
    const search = await client.search({ keyword: 'hello', page: 2 });
    assert.equal(search.items.length, 1);
    assert.equal(search.items[0]?.id, '5821859b5f6b9a4f93dbf6e9');
    assert.equal(search.items[0]?.coverUrl, 'https://storage.example/static/thumb.jpg');
    assert.deepEqual(search.items[0]?.tags, ['tag1', 'Category']);
    assert.equal(search.items[0]?.bookCount, 3);
    assert.equal(search.items[0]?.pageCount, 12);
    assert.equal(search.hasNext, true);

    assert.equal(calls.length, 2);
    assert.match(calls[0]!.input, /auth\/sign-in$/);
    assert.equal(calls[0]!.init.method, 'POST');
    assert.equal(headerValue(calls[0]!.init, 'authorization'), null);
    assert.match(calls[1]!.input, /comics\/advanced-search\?page=2$/);
    const time = headerValue(calls[1]!.init, 'time') ?? '';
    const nonce = headerValue(calls[1]!.init, 'nonce') ?? '';
    const expectedSignature = createPicacgSignature(
      'comics/advanced-search?page=2',
      time,
      nonce,
      'POST',
    );
    assert.equal(headerValue(calls[1]!.init, 'signature'), expectedSignature);
    assert.equal(headerValue(calls[1]!.init, 'authorization'), 'token-abc');
    assert.equal(JSON.parse(String(calls[1]!.init.body)).keyword, 'hello');

    const chapters = await client.getChapters('5821859b5f6b9a4f93dbf6e9');
    assert.deepEqual(
      chapters.map((chapter) => chapter.id),
      ['5821859b5f6b9a4f93dbf6e9_1', '5821859b5f6b9a4f93dbf6e9_2'],
    );
    assert.equal(chapters[0]?.title, 'First');

    const pages = await client.getPages('5821859b5f6b9a4f93dbf6e9_1');
    assert.deepEqual(
      pages.map((page) => page.url),
      ['https://storage.example/static/p1.jpg', 'https://storage.example/static/p2.jpg'],
    );
    assert.equal(calls.length, 4);
  } finally {
    restore();
  }
});

test('E-Hentai parses search rows, ids, gdata tags, paginated pages, and images', async () => {
  assert.deepEqual(parseEhentaiId('4441383_4680ac1118'), {
    gid: '4441383',
    token: '4680ac1118',
  });
  assert.deepEqual(parseEhentaiId('https://e-hentai.org/g/4441383/4680ac1118/'), {
    gid: '4441383',
    token: '4680ac1118',
  });

  const searchHtml = `
    <table class="itg gltc"><tbody>
      <tr><td class="gl1c glcat"><div class="cn ct1">Misc</div></td>
      <td class="gl2c"><div class="glthumb"><img alt="Row Title" data-src="https://ehgt.org/cover.webp" src="data:image/gif;base64,AQ==" /></div><div>62 pages</div></td>
      <td class="gl3c glname"><a href="https://e-hentai.org/g/4441383/4680ac1118/"><div class="glink">Row Title</div>
      <div><div class="gt" title="language:english">english</div><div class="gt" title="artist:teenx">teenx</div></div></a></td></tr>
    </tbody></table>
    <a id="dnext" href="https://e-hentai.org/?f_search=test&amp;next=1">Next &gt;</a>`;

  const parsed = parseEhentaiSearchHtml(searchHtml, 'https://e-hentai.org');
  assert.equal(parsed.hasNext, true);
  assert.equal(parsed.items.length, 1);
  assert.equal(parsed.items[0]?.id, '4441383_4680ac1118');
  assert.equal(parsed.items[0]?.title, 'Row Title');
  assert.equal(parsed.items[0]?.coverUrl, 'https://ehgt.org/cover.webp');
  assert.equal(parsed.items[0]?.bookCount, 1);
  assert.equal(parsed.items[0]?.pageCount, 62);
  assert.deepEqual(parsed.items[0]?.tags, ['Misc', 'language:english', 'artist:teenx']);

  const calls: FetchCall[] = [];
  const restore = stubFetchSequence(
    [
      { body: searchHtml, contentType: 'text/html' },
      {
        body: JSON.stringify({
          gmetadata: [
            {
              gid: 4441383,
              token: '4680ac1118',
              title: 'Row Title',
              title_jpn: '日本語タイトル',
              category: 'Misc',
              thumb: 'https://ehgt.org/cover.webp',
              posted: '1798566072',
              filecount: '62',
              tags: ['language:english', 'artist:teenx', 'female:anal'],
            },
          ],
        }),
        contentType: 'application/json',
      },
      {
        body: `<a href="https://e-hentai.org/s/aaa/4441383-2">2</a><a href="https://e-hentai.org/s/bbb/4441383-1">1</a><a href="https://e-hentai.org/g/4441383/4680ac1118/?p=1">2</a>`,
        contentType: 'text/html',
      },
      {
        body: `<a href="https://e-hentai.org/s/ccc/4441383-3">3</a>`,
        contentType: 'text/html',
      },
      {
        body: `<img id="img" src="https://img.example/page1.webp" style="width:1280px" />`,
        contentType: 'text/html',
      },
      { body: new Uint8Array([1, 2, 3]), contentType: 'image/webp' },
    ],
    calls,
  );

  try {
    const client = new EhentaiClient();
    const search = await client.search({ keyword: 'test', page: 1 });
    assert.equal(search.items.length, 1);
    const series = await client.getSeries('4441383_4680ac1118');
    assert.deepEqual(series.tags, ['Misc', 'language:english', 'artist:teenx', 'female:anal']);
    assert.deepEqual(series.authors, ['teenx']);
    assert.deepEqual(series.aliases, ['日本語タイトル']);
    assert.equal(series.pageCount, 62);

    const pages = await client.getPages('4441383_4680ac1118');
    assert.deepEqual(
      pages.map((page) => page.index),
      [1, 2, 3],
    );
    assert.deepEqual(
      pages.map((page) => page.url),
      [
        'https://e-hentai.org/s/bbb/4441383-1',
        'https://e-hentai.org/s/aaa/4441383-2',
        'https://e-hentai.org/s/ccc/4441383-3',
      ],
    );
    const image = await client.fetchPageImage(pages[0]!);
    assert.equal(image.contentType, 'image/webp');
    assert.deepEqual([...image.data], [1, 2, 3]);
  } finally {
    restore();
  }
});

test('E-Hentai original quality uses fullimg and falls back to resized image', async () => {
  const calls: FetchCall[] = [];
  const pageHtml = `<img id="img" src="https://ehgt.org/resized.webp" /><a href="/fullimg/4441383/1/key/page.png">Download original</a>`;
  const restore = stubFetchSequence(
    [
      { body: pageHtml, contentType: 'text/html' },
      { body: '<html>login required</html>', contentType: 'text/html' },
      { body: new Uint8Array([7, 8, 9]), contentType: 'image/webp' },
    ],
    calls,
  );
  try {
    const client = new EhentaiClient({ baseUrl: 'https://e-hentai.org' });
    const image = await client.fetchPageImage(
      { provider: 'ehentai', index: 1, url: 'https://e-hentai.org/s/abc/4441383-1' },
      { quality: 'original' },
    );
    assert.equal(image.contentType, 'image/webp');
    assert.deepEqual([...image.data], [7, 8, 9]);
    assert.equal(calls.length, 3);
    assert.equal(calls[1]!.input, 'https://e-hentai.org/fullimg/4441383/1/key/page.png');
    assert.equal(calls[2]!.input, 'https://ehgt.org/resized.webp');
  } finally {
    restore();
  }
});

test('E-Hentai requests configured resample resolution', async () => {
  const calls: FetchCall[] = [];
  const pageHtml = `<img id="img" src="https://hath.example/h/abc-123-1280-1800-webp/keystamp=1;fileindex=2;xres=1280/001.webp" />`;
  const restore = stubFetchSequence(
    [
      { body: pageHtml, contentType: 'text/html' },
      { body: new Uint8Array([1, 2, 3]), contentType: 'image/webp' },
    ],
    calls,
  );
  try {
    const client = new EhentaiClient({ baseUrl: 'https://e-hentai.org' });
    const image = await client.fetchPageImage(
      { provider: 'ehentai', index: 1, url: 'https://e-hentai.org/s/abc/4441383-1' },
      { quality: '2560' },
    );
    assert.equal(image.contentType, 'image/webp');
    assert.equal(calls.length, 2);
    assert.equal(
      calls[1]!.input,
      'https://hath.example/h/abc-123-1280-1800-webp/keystamp=1;fileindex=2;xres=2560/001.webp',
    );
    assert.match(headerValue(calls[0]!.init, 'cookie') ?? '', /xres=2560/);
  } finally {
    restore();
  }
});

test('E-Hentai parses GP balance and download costs from archive page', async () => {
  const calls: FetchCall[] = [];
  const html = `<div id="db">
    <h1>Test Gallery</h1>
    <p>Current Funds:</p><p>6,982,528 GP &nbsp; 7,902,714 Credits</p>
    <div>
      <div>Download Cost: &nbsp; <strong>123 GP</strong></div>
      <form><input type="hidden" name="dltype" value="org" /></form>
      <p>Estimated Size: &nbsp; <strong>10 MiB</strong></p>
    </div>
    <div>
      <div>Download Cost: &nbsp; <strong>Free!</strong></div>
      <form><input type="hidden" name="dltype" value="res" /></form>
    </div>
    <table><tr>
      <td><p><a href="#" onclick="return do_hathdl('1280')">1280x</a></p><p>28.49 MiB</p><p>Free</p></td>
    </tr></table>
  </div>`;
  const homeHtml = `<div class="homebox"><p>You are currently at <strong>1,234</strong> towards your account limit of <strong>5,000</strong>.</p><p>You can reset your image quota by spending <strong>100</strong> GP.</p></div>`;
  const restore = stubFetchSequence(
    [
      { body: html, contentType: 'text/html' },
      { body: homeHtml, contentType: 'text/html' },
      { body: homeHtml, contentType: 'text/html' },
    ],
    calls,
  );
  try {
    const client = new EhentaiClient({ cookie: 'ipb_member_id=1; ipb_pass_hash=abc' });
    const original = await client.getDownloadInfo('4441383_4680ac1118', 'original');
    assert.equal(original.loggedIn, true);
    assert.equal(original.gpBalance, 6982528);
    assert.equal(original.credits, 7902714);
    assert.equal(original.costGp, 123);
    assert.equal(original.costLabel, '123 GP');
    assert.equal(original.sufficient, true);
    assert.equal(original.imageLimit?.remaining, 3766);
    assert.equal(original.imageLimit?.resetCostGp, 100);

    const resampled = await client.getDownloadInfo('4441383_4680ac1118', '1280');
    assert.equal(resampled.gpRequired, false);
    assert.equal(resampled.costGp, null);
    assert.equal(resampled.costLabel, '不消耗 GP');
    assert.equal(resampled.imageLimit?.used, 1234);
    assert.equal(calls.length, 3);
    assert.match(calls[0]!.input, /archiver\.php\?gid=4441383&token=4680ac1118$/);
    assert.match(calls[1]!.input, /home\.php$/);

    const guestClient = new EhentaiClient();
    const guest = await guestClient.getDownloadInfo('4441383_4680ac1118', 'original');
    assert.equal(guest.gpRequired, true);
    assert.equal(guest.loggedIn, false);
    assert.equal(guest.loginRequired, true);
  } finally {
    restore();
  }
});

test('E-Hentai fetches proxied cover images with session headers', async () => {
  const calls: FetchCall[] = [];
  const restore = stubFetchSequence(
    [{ body: new Uint8Array([4, 5, 6]), contentType: 'image/webp' }],
    calls,
  );
  try {
    const client = new EhentaiClient({
      baseUrl: 'https://e-hentai.org',
      cookie: 'ipb_member_id=1; ipb_pass_hash=abc',
    });
    const image = await client.fetchImageUrl('https://ehgt.org/cover.webp');
    assert.equal(image.contentType, 'image/webp');
    assert.deepEqual([...image.data], [4, 5, 6]);
    assert.equal(calls.length, 1);
    assert.equal(headerValue(calls[0]!.init, 'referer'), 'https://e-hentai.org/');
    assert.match(headerValue(calls[0]!.init, 'cookie') ?? '', /ipb_member_id=1/);
  } finally {
    restore();
  }
});

function encryptJmPayload(payload: unknown, time: number): string {
  const secret = `185Hcomic3PAPP7R`;
  const keyHash = createHash('md5').update(`${time}${secret}`).digest('hex');
  const key = Buffer.from(keyHash, 'utf8');
  const cipher = createCipheriv('aes-256-ecb', key, null);
  return Buffer.concat([
    cipher.update(Buffer.from(JSON.stringify(payload), 'utf8')),
    cipher.final(),
  ]).toString('base64');
}

test('JMComic decrypts API responses and maps search/album/chapters/pages', async () => {
  const time = 1_700_000_000;
  const now = () => time * 1000;
  const calls: FetchCall[] = [];
  const encrypted = (payload: unknown) =>
    JSON.stringify({ code: 200, data: encryptJmPayload(payload, time) });
  const restore = stubFetchSequence(
    [
      {
        body: encrypted({
          total: 1,
          content: [
            {
              id: '1487787',
              name: 'JM Test',
              author: 'JM Author',
              category: { title: '同人' },
              category_sub: { title: '短篇' },
            },
          ],
        }),
        contentType: 'application/json',
      },
      {
        body: encrypted({
          id: '1487787',
          name: 'JM Album',
          description: '<p>Desc</p>',
          author: ['JM Author'],
          works: [],
          actors: [],
          tags: ['TagA'],
          series: [
            { id: '1002', sort: 2, name: '' },
            { id: '1001', sort: 1, name: '第1話 标题' },
          ],
          addtime: 1_700_000_000,
        }),
        contentType: 'application/json',
      },
      {
        body: encrypted({
          id: '1487787',
          name: 'JM Album',
          description: '<p>Desc</p>',
          author: ['JM Author'],
          works: [],
          actors: [],
          tags: ['TagA'],
          series: [
            { id: '1002', sort: 2, name: '' },
            { id: '1001', sort: 1, name: '第1話 标题' },
          ],
          addtime: 1_700_000_000,
        }),
        contentType: 'application/json',
      },
      {
        body: encrypted({ images: ['00001.webp', '00002.gif'] }),
        contentType: 'application/json',
      },
    ],
    calls,
  );

  try {
    const client = new JmcomicClient({
      baseUrl: 'https://jm.example',
      imageBaseUrl: 'https://img.example',
      now,
    });
    const search = await client.search({ keyword: 'test', page: 1 });
    assert.equal(search.items.length, 1);
    assert.equal(search.items[0]?.title, 'JM Test');
    assert.equal(search.items[0]?.coverUrl, 'https://img.example/media/albums/1487787_3x4.jpg');
    assert.deepEqual(search.items[0]?.tags, ['同人', '短篇']);

    const series = await client.getSeries('1487787');
    assert.equal(series.title, 'JM Album');
    assert.deepEqual(series.authors, ['JM Author']);
    assert.equal(series.description, 'Desc');

    const chapters = await client.getChapters('1487787');
    assert.deepEqual(
      chapters.map((chapter) => [chapter.id, chapter.index, chapter.title]),
      [
        ['1001', 1, '第1話 标题'],
        ['1002', 2, '第2話'],
      ],
    );

    const pages = await client.getPages('1487787');
    assert.equal(pages.length, 2);
    assert.equal(pages[0]?.url, 'https://img.example/media/photos/1487787/00001.webp');
    const expectedSegments = computeJmScrambleSegments('1487787', '00001.webp');
    assert.ok(expectedSegments > 0);
    assert.equal(pages[0]?.transform?.segments, expectedSegments);
    assert.equal(pages[1]?.transform, undefined);

    const headers = new Headers(calls[0]!.init.headers);
    assert.equal(
      headers.get('token'),
      createHash('md5').update(`${time}18comicAPPContent`).digest('hex'),
    );
    assert.equal(headers.get('tokenparam'), `${time},2.0.16`);
    assert.match(calls[0]!.input, /\/search\?search_query=test&o=mr$/);
  } finally {
    restore();
  }
});

test('JMComic logs in with credentials, caches session cookie, and reuses it', async () => {
  const time = 1_700_000_000;
  const calls: FetchCall[] = [];
  const sessions: string[] = [];
  const profiles: Array<Record<string, string | undefined>> = [];
  const encrypted = (payload: unknown) =>
    JSON.stringify({ code: 200, data: encryptJmPayload(payload, time) });
  const restore = stubFetchSequence(
    [
      {
        body: encrypted({
          uid: '123',
          username: 'jm-login-user',
          photo: 'avatar.jpg',
          s: 'avs-session-token',
        }),
        contentType: 'application/json',
      },
      {
        body: encrypted({ nickName: '登录昵称', photo: 'profile.jpg' }),
        contentType: 'application/json',
      },
      { body: encrypted({ total: 0, content: [] }), contentType: 'application/json' },
    ],
    calls,
  );

  try {
    const client = new JmcomicClient({
      baseUrl: 'https://jm.example',
      imageBaseUrl: 'https://img.example',
      username: 'jm-login-user',
      password: 'jm-login-pass',
      now: () => time * 1000,
      onSessionCookie: (cookie) => sessions.push(cookie),
      onProfile: (profile) => profiles.push(profile),
    });
    const result = await client.search({ keyword: 'test', page: 1 });
    assert.equal(result.items.length, 0);
    assert.match(calls[0]!.input, /\/login$/);
    assert.equal(calls[0]!.init.method, 'POST');
    assert.equal(String(calls[0]!.init.body), 'username=jm-login-user&password=jm-login-pass');
    assert.equal(headerValue(calls[0]!.init, 'cookie'), null);
    assert.equal(headerValue(calls[1]!.init, 'cookie'), 'AVS=avs-session-token');
    assert.deepEqual(sessions, ['AVS=avs-session-token']);
    assert.deepEqual(profiles, [
      {
        uid: '123',
        username: '登录昵称',
        avatarUrl: 'https://img.example/media/users/profile.jpg',
      },
    ]);
  } finally {
    restore();
  }
});

test('JMComic scramble segment calculation and decoding swaps row blocks', async () => {
  assert.equal(computeJmScrambleSegments('1000', '0001.jpg'), 0);
  assert.equal(computeJmScrambleSegments('250000', '0001.jpg'), 10);
  assert.ok(computeJmScrambleSegments('300000', '0001.jpg') >= 2);

  const width = 2;
  const height = 4;
  const rows = [
    [255, 0, 0],
    [0, 255, 0],
    [0, 0, 255],
    [255, 255, 0],
  ];
  const raw = Buffer.alloc(width * height * 3);
  rows.forEach((color, row) => {
    for (let x = 0; x < width; x += 1) {
      const offset = (row * width + x) * 3;
      raw[offset] = color[0]!;
      raw[offset + 1] = color[1]!;
      raw[offset + 2] = color[2]!;
    }
  });
  const png = await sharp(raw, { raw: { width, height, channels: 3 } })
    .png()
    .toBuffer();
  const decoded = await descrambleJmImage(png, 2);
  assert.ok(decoded);
  const resultRaw = await sharp(Buffer.from(decoded.data)).raw().toBuffer();
  const pixelAt = (row: number) => [...resultRaw.subarray(row * width * 3, row * width * 3 + 3)];
  assert.deepEqual(pixelAt(0), [0, 0, 255]);
  assert.deepEqual(pixelAt(1), [255, 255, 0]);
  assert.deepEqual(pixelAt(2), [255, 0, 0]);
  assert.deepEqual(pixelAt(3), [0, 255, 0]);
});
