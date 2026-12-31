import { test } from 'bun:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { ConfigKey } from '../src/modules/config/types.js';
import { validateMangaConfigValue } from '../src/modules/config/utils/manga.js';
import {
  createCbz,
  readCbzComicInfo,
  replaceCbzComicInfo,
  updateCbzComicInfo,
} from '../src/modules/manga/utils/cbz.js';
import {
  buildChapterLinkMatches,
  buildChapterMatchKeys,
  extractChapterNumber,
  matchesChapterKeys,
} from '../src/modules/manga/utils/chapter-match.js';
import { parseComicInfoXml, parseSeriesJson } from '../src/modules/manga/utils/metadata-files.js';
import { resolveLocalSeriesDirectory } from '../src/modules/manga/utils/series.js';

test('validates manga library roots config', () => {
  assert.equal(validateMangaConfigValue(ConfigKey.mangaLibraryRoots, ''), undefined);
  assert.equal(
    validateMangaConfigValue(ConfigKey.mangaLibraryRoots, '["/mnt/manga","/Volumes/Comics"]'),
    undefined,
  );
  assert.equal(
    validateMangaConfigValue(ConfigKey.mangaLibraryRoots, '["relative/path"]'),
    'invalidMangaProviderConfig',
  );
  assert.equal(
    validateMangaConfigValue(ConfigKey.mangaLibraryRoots, '{"roots":[]}'),
    'invalidMangaProviderConfig',
  );
  assert.equal(
    validateMangaConfigValue(ConfigKey.mangaLibraryRoots, '["/mnt/a\n/mnt/b"]'),
    'invalidMangaProviderConfig',
  );
});

test('parses ComicInfo.xml metadata', () => {
  const parsed = parseComicInfoXml(`<?xml version="1.0"?>
    <ComicInfo>
      <Series>测试 &amp; 系列</Series>
      <Title><![CDATA[第 3 话]]></Title>
      <Number>3</Number>
      <Summary>简介内容</Summary>
      <Tags>标签A, 标签B，标签A</Tags>
      <Writer>作者甲, 作者乙</Writer>
      <Status>Ended</Status>
    </ComicInfo>`);
  assert.equal(parsed.series, '测试 & 系列');
  assert.equal(parsed.title, '第 3 话');
  assert.equal(parsed.number, 3);
  assert.equal(parsed.summary, '简介内容');
  assert.deepEqual(parsed.tags, ['标签A', '标签B']);
  assert.deepEqual(parsed.authors, ['作者甲', '作者乙']);
  assert.equal(parsed.status, 'completed');
});

test('parses Komga series.json metadata', () => {
  const parsed = parseSeriesJson(
    JSON.stringify({
      version: '1.0.0',
      metadata: {
        type: 'comicSeries',
        name: '系列名',
        description_text: '描述',
        tags: ['奇幻'],
        authors: ['作者'],
        status: 'Continuing',
      },
    }),
  );
  assert.equal(parsed?.title, '系列名');
  assert.equal(parsed?.description, '描述');
  assert.deepEqual(parsed?.tags, ['奇幻']);
  assert.deepEqual(parsed?.authors, ['作者']);
  assert.equal(parsed?.status, 'ongoing');
  assert.equal(parseSeriesJson('not-json'), null);
});

test('matches local and provider chapter names', () => {
  assert.equal(extractChapterNumber('第12话 标题'), '12');
  assert.equal(extractChapterNumber('CH.012'), '12');
  assert.equal(extractChapterNumber('１２ 话'), '12');
  assert.equal(extractChapterNumber('序章'), undefined);

  const keys = buildChapterMatchKeys(['第02话 标题', '第2话.cbz']);
  assert.equal(matchesChapterKeys(keys, ['第2话 标题']), true);
  assert.equal(matchesChapterKeys(keys, ['第3话']), false);
  assert.equal(matchesChapterKeys(buildChapterMatchKeys(['序章']), ['序 章']), true);
});

test('resolves local series directory from chapter rows', () => {
  const base = {
    id: 1,
    provider: 'local',
    providerName: '本地',
    seriesId: 'local:test',
    localSeriesId: 'local:test',
    seriesTitle: '',
    seriesUrl: '',
    seriesCoverUrl: null,
    description: '',
    tags: '[]',
    metadata: '{}',
    chapterId: 'chapter-01',
    chapterTitle: '',
    chapterIndex: 1,
    pageCount: null,
    quality: 'local',
    localPath: '/mnt/manga/demo/01.cbz',
    localCoverPath: null,
    downloadStatus: 'done',
    downloadError: '',
    fileSize: null,
    fileMtime: null,
    sha256: null,
    origin: 'local',
    downloadedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  assert.equal(resolveLocalSeriesDirectory([base]), '/mnt/manga/demo');
  assert.equal(
    resolveLocalSeriesDirectory([{ ...base, chapterId: '.', localPath: '/mnt/manga/demo' }]),
    '/mnt/manga/demo',
  );
  assert.equal(resolveLocalSeriesDirectory([]), undefined);
});

test('reads and updates ComicInfo inside CBZ', async () => {
  const directory = mkdtempSync(path.join(os.tmpdir(), 'velo-cbz-'));
  try {
    const image = new Uint8Array([1, 2, 3]);
    const cbz = createCbz([
      { name: '001.jpg', data: image },
      {
        name: 'ComicInfo.xml',
        data: Buffer.from('<ComicInfo><Series>旧名</Series><Tags>旧</Tags></ComicInfo>'),
      },
    ]);
    const file = path.join(directory, 'chapter.cbz');
    writeFileSync(file, Buffer.from(cbz));
    const xml = await readCbzComicInfo(file);
    const parsed = parseComicInfoXml(xml ?? '');
    assert.equal(parsed.series, '旧名');

    const updated = updateCbzComicInfo(cbz, {
      seriesTitle: '新名',
      tags: ['新标签'],
      title: '第一话',
      number: 1,
      writer: '作者甲',
      summary: '新简介',
      publisher: '出版社',
    });
    writeFileSync(file, Buffer.from(updated));
    const updatedParsed = parseComicInfoXml((await readCbzComicInfo(file)) ?? '');
    assert.equal(updatedParsed.series, '新名');
    assert.equal(updatedParsed.title, '第一话');
    assert.equal(updatedParsed.number, 1);
    assert.equal(updatedParsed.summary, '新简介');
    assert.equal(updatedParsed.publisher, '出版社');
    assert.deepEqual(updatedParsed.authors, ['作者甲']);
    assert.deepEqual(updatedParsed.tags, ['新标签']);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('matches local chapters to unique provider chapters for persistent mapping', () => {
  const matches = buildChapterLinkMatches(
    [
      { id: 1, title: '第1話', fileName: '第1話.cbz' },
      { id: 2, title: '第2話', fileName: '第2話.cbz' },
      { id: 3, title: '番外', fileName: '番外.cbz' },
    ],
    [
      { id: 'c1', title: '第1话 正确标题' },
      { id: 'c2', title: '第2话' },
      { id: 'c3', title: '第3话' },
    ],
  );
  assert.deepEqual(matches, [
    { localChapterId: 1, providerChapterId: 'c1' },
    { localChapterId: 2, providerChapterId: 'c2' },
  ]);
});

test('replaces whole ComicInfo inside CBZ', async () => {
  const directory = mkdtempSync(path.join(os.tmpdir(), 'velo-cbz-replace-'));
  try {
    const image = new Uint8Array([9, 8, 7]);
    const cbz = createCbz([
      { name: '001.jpg', data: image },
      { name: 'ComicInfo.xml', data: Buffer.from('<ComicInfo><Series>旧</Series></ComicInfo>') },
    ]);
    const file = path.join(directory, 'chapter.cbz');
    const updated = replaceCbzComicInfo(
      cbz,
      '<ComicInfo><Series>新系列</Series><Title>新标题</Title><Number>5</Number></ComicInfo>',
    );
    writeFileSync(file, Buffer.from(updated));
    const parsed = parseComicInfoXml((await readCbzComicInfo(file)) ?? '');
    assert.equal(parsed.series, '新系列');
    assert.equal(parsed.title, '新标题');
    assert.equal(parsed.number, 5);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
