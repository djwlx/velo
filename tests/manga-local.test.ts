import { test } from 'bun:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { ConfigKey } from '../src/modules/config/types.js';
import { validateMangaConfigValue } from '../src/modules/config/utils/manga.js';
import { createCbz, readCbzComicInfo, updateCbzComicInfo } from '../src/modules/manga/utils/cbz.js';
import {
  buildChapterMatchKeys,
  extractChapterNumber,
  matchesChapterKeys,
} from '../src/modules/manga/utils/chapter-match.js';
import { parseComicInfoXml, parseSeriesJson } from '../src/modules/manga/utils/metadata-files.js';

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
    });
    writeFileSync(file, Buffer.from(updated));
    const updatedParsed = parseComicInfoXml((await readCbzComicInfo(file)) ?? '');
    assert.equal(updatedParsed.series, '新名');
    assert.equal(updatedParsed.title, '第一话');
    assert.equal(updatedParsed.number, 1);
    assert.deepEqual(updatedParsed.tags, ['新标签']);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
