import { open } from 'node:fs/promises';
import { inflateRawSync } from 'node:zlib';

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index += 1) {
    let value = index;
    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    table[index] = value >>> 0;
  }
  return table;
})();

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc = CRC_TABLE[(crc ^ byte) & 0xff]! ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function dosDateTime(date: Date): { time: number; date: number } {
  const year = Math.max(1980, date.getFullYear());
  return {
    time:
      ((date.getHours() & 0x1f) << 11) |
      ((date.getMinutes() & 0x3f) << 5) |
      ((date.getSeconds() >> 1) & 0x1f),
    date:
      (((year - 1980) & 0x7f) << 9) |
      (((date.getMonth() + 1) & 0x0f) << 5) |
      (date.getDate() & 0x1f),
  };
}

export type CbzEntry = {
  name: string;
  data: Uint8Array;
};

/** 生成 store 模式 ZIP（CBZ），图片本身已压缩，不再重复压缩。 */
export function createCbz(entries: CbzEntry[]): Uint8Array {
  const { time, date } = dosDateTime(new Date());
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const name = Buffer.from(entry.name, 'utf8');
    const data = Buffer.from(entry.data);
    const crc = crc32(data);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(date, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    localParts.push(local, name, data);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt16LE(time, 12);
    central.writeUInt16LE(date, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, name);

    offset += local.length + name.length + data.length;
  }

  const centralDirectory = Buffer.concat(centralParts);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralDirectory.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDirectory, end]);
}

export type CbzMetadataUpdate = {
  seriesTitle: string;
  tags: string[];
  title?: string;
  number?: number;
  writer?: string;
  summary?: string;
  publisher?: string;
};

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;
const EOCD_MIN_SIZE = 22;
const MAX_COMMENT_SIZE = 0xffff;
const IMAGE_EXTENSION = /\.(?:jpe?g|png|webp|gif|avif)$/i;

function escapeXmlText(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function setXmlTag(xml: string, tag: string, value: string): string {
  const escaped = escapeXmlText(value);
  const pattern = new RegExp(`(<${tag}\\b[^>]*>)[\\s\\S]*?(</${tag}>)`, 'i');
  if (pattern.test(xml)) {
    return xml.replace(pattern, (_match, start: string, end: string) => `${start}${escaped}${end}`);
  }
  if (/<\/ComicInfo>/i.test(xml)) {
    return xml.replace(/<\/ComicInfo>/i, (match) => `  <${tag}>${escaped}</${tag}>\n${match}`);
  }
  return xml;
}

function readZipEntries(buffer: Buffer): CbzEntry[] | null {
  if (buffer.length < EOCD_MIN_SIZE) return null;
  const tailStart = Math.max(0, buffer.length - EOCD_MIN_SIZE - MAX_COMMENT_SIZE);
  let eocdOffset = -1;
  for (let offset = buffer.length - EOCD_MIN_SIZE; offset >= tailStart; offset -= 1) {
    if (buffer.readUInt32LE(offset) === EOCD_SIGNATURE) {
      eocdOffset = offset;
      break;
    }
  }
  if (eocdOffset < 0) return null;

  const entryCount = buffer.readUInt16LE(eocdOffset + 10);
  const centralSize = buffer.readUInt32LE(eocdOffset + 12);
  const centralOffset = buffer.readUInt32LE(eocdOffset + 16);
  if (
    centralSize === 0xffffffff ||
    centralOffset === 0xffffffff ||
    centralSize === 0 ||
    centralOffset + centralSize > buffer.length
  ) {
    return null;
  }

  const entries: CbzEntry[] = [];
  let offset = centralOffset;
  const centralEnd = centralOffset + centralSize;
  for (let index = 0; index < entryCount; index += 1) {
    if (offset + 46 > centralEnd || buffer.readUInt32LE(offset) !== CENTRAL_SIGNATURE) {
      return null;
    }
    const method = buffer.readUInt16LE(offset + 10);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const nameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    const localHeaderOffset = buffer.readUInt32LE(offset + 42);
    const nameStart = offset + 46;
    const nameEnd = nameStart + nameLength;
    if (nameEnd > centralEnd) return null;
    const name = buffer.subarray(nameStart, nameEnd).toString('utf8');

    if (
      localHeaderOffset + 30 > buffer.length ||
      buffer.readUInt32LE(localHeaderOffset) !== LOCAL_SIGNATURE
    ) {
      return null;
    }
    const localNameLength = buffer.readUInt16LE(localHeaderOffset + 26);
    const localExtraLength = buffer.readUInt16LE(localHeaderOffset + 28);
    const dataOffset = localHeaderOffset + 30 + localNameLength + localExtraLength;
    const dataEnd = dataOffset + compressedSize;
    if (dataEnd > buffer.length) return null;
    const compressed = buffer.subarray(dataOffset, dataEnd);
    let data: Buffer;
    try {
      if (method === 0) data = compressed;
      else if (method === 8) data = inflateRawSync(compressed);
      else return null;
    } catch {
      return null;
    }
    entries.push({ name, data });
    offset = nameEnd + extraLength + commentLength;
  }
  return entries;
}

function buildComicInfoXml(update: CbzMetadataUpdate, imageCount: number): string {
  const tagsText = escapeXmlText(update.tags.join(', '));
  return [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<ComicInfo>',
    `  <Series>${escapeXmlText(update.seriesTitle)}</Series>`,
    ...(update.title ? [`  <Title>${escapeXmlText(update.title)}</Title>`] : []),
    ...(update.number !== undefined ? [`  <Number>${update.number}</Number>`] : []),
    ...(update.writer ? [`  <Writer>${escapeXmlText(update.writer)}</Writer>`] : []),
    ...(update.summary ? [`  <Summary>${escapeXmlText(update.summary)}</Summary>`] : []),
    ...(update.publisher ? [`  <Publisher>${escapeXmlText(update.publisher)}</Publisher>`] : []),
    `  <Genre>${tagsText}</Genre>`,
    `  <Tags>${tagsText}</Tags>`,
    `  <PageCount>${imageCount}</PageCount>`,
    '  <Manga>YesAndRightToLeft</Manga>',
    '  <LanguageISO>zh</LanguageISO>',
    '</ComicInfo>',
  ].join('\n');
}

/** 整体替换 CBZ 内的 ComicInfo.xml，保持其余条目内容和顺序不变。 */
export function replaceCbzComicInfo(buffer: Uint8Array, xml: string): Uint8Array {
  const entries = readZipEntries(Buffer.from(buffer));
  if (!entries) throw new Error('invalid cbz archive');
  const index = entries.findIndex(
    (entry) => entry.name.split('/').at(-1)?.toLowerCase() === 'comicinfo.xml',
  );
  const data = Buffer.from(xml, 'utf8');
  if (index >= 0) {
    entries[index] = { name: entries[index]!.name, data };
  } else {
    entries.push({ name: 'ComicInfo.xml', data });
  }
  return createCbz(entries);
}

/** 重写 CBZ 内的 ComicInfo.xml，保持其余条目内容和顺序不变。 */
export function updateCbzComicInfo(buffer: Uint8Array, update: CbzMetadataUpdate): Uint8Array {
  const entries = readZipEntries(Buffer.from(buffer));
  if (!entries) throw new Error('invalid cbz archive');

  const comicInfoIndex = entries.findIndex(
    (entry) => entry.name.split('/').at(-1)?.toLowerCase() === 'comicinfo.xml',
  );
  const imageCount = entries.filter(
    (entry) => !entry.name.endsWith('/') && IMAGE_EXTENSION.test(entry.name),
  ).length;
  const tagsText = update.tags.join(', ');

  if (comicInfoIndex >= 0) {
    const entry = entries[comicInfoIndex]!;
    let xml = Buffer.from(entry.data).toString('utf8');
    xml = setXmlTag(xml, 'Series', update.seriesTitle);
    if (update.title !== undefined) xml = setXmlTag(xml, 'Title', update.title);
    if (update.number !== undefined) xml = setXmlTag(xml, 'Number', String(update.number));
    if (update.writer !== undefined) xml = setXmlTag(xml, 'Writer', update.writer);
    if (update.summary !== undefined) xml = setXmlTag(xml, 'Summary', update.summary);
    if (update.publisher !== undefined) xml = setXmlTag(xml, 'Publisher', update.publisher);
    xml = setXmlTag(xml, 'Genre', tagsText);
    xml = setXmlTag(xml, 'Tags', tagsText);
    entries[comicInfoIndex] = { name: entry.name, data: Buffer.from(xml, 'utf8') };
  } else {
    entries.push({
      name: 'ComicInfo.xml',
      data: Buffer.from(buildComicInfoXml(update, imageCount), 'utf8'),
    });
  }
  return createCbz(entries);
}

type ZipFileEntry = {
  name: string;
  method: number;
  compressedSize: number;
  localHeaderOffset: number;
};

async function readFileCentralDirectory(
  handle: Awaited<ReturnType<typeof open>>,
  size: number,
): Promise<ZipFileEntry[] | null> {
  const tailLength = Math.min(size, EOCD_MIN_SIZE + MAX_COMMENT_SIZE);
  if (tailLength < EOCD_MIN_SIZE) return null;
  const tail = Buffer.alloc(tailLength);
  await handle.read(tail, 0, tailLength, size - tailLength);
  let eocdOffset = -1;
  for (let offset = tail.length - EOCD_MIN_SIZE; offset >= 0; offset -= 1) {
    if (tail.readUInt32LE(offset) === EOCD_SIGNATURE) {
      eocdOffset = offset;
      break;
    }
  }
  if (eocdOffset < 0) return null;

  const entryCount = tail.readUInt16LE(eocdOffset + 10);
  const centralSize = tail.readUInt32LE(eocdOffset + 12);
  const centralOffset = tail.readUInt32LE(eocdOffset + 16);
  if (
    centralSize === 0xffffffff ||
    centralOffset === 0xffffffff ||
    centralSize === 0 ||
    centralOffset + centralSize > size
  ) {
    return null;
  }
  const central = Buffer.alloc(centralSize);
  await handle.read(central, 0, centralSize, centralOffset);
  const entries: ZipFileEntry[] = [];
  let offset = 0;
  for (let index = 0; index < entryCount; index += 1) {
    if (offset + 46 > central.length || central.readUInt32LE(offset) !== CENTRAL_SIGNATURE) {
      break;
    }
    const method = central.readUInt16LE(offset + 10);
    const compressedSize = central.readUInt32LE(offset + 20);
    const nameLength = central.readUInt16LE(offset + 28);
    const extraLength = central.readUInt16LE(offset + 30);
    const commentLength = central.readUInt16LE(offset + 32);
    const localHeaderOffset = central.readUInt32LE(offset + 42);
    const nameStart = offset + 46;
    const nameEnd = nameStart + nameLength;
    if (nameEnd > central.length) break;
    entries.push({
      name: central.subarray(nameStart, nameEnd).toString('utf8'),
      method,
      compressedSize,
      localHeaderOffset,
    });
    offset = nameEnd + extraLength + commentLength;
  }
  return entries;
}

async function readFileEntryData(
  handle: Awaited<ReturnType<typeof open>>,
  entry: ZipFileEntry,
): Promise<Buffer | null> {
  if (entry.compressedSize === 0) return Buffer.alloc(0);
  const localHeader = Buffer.alloc(30);
  await handle.read(localHeader, 0, localHeader.length, entry.localHeaderOffset);
  if (localHeader.readUInt32LE(0) !== LOCAL_SIGNATURE) return null;
  const nameLength = localHeader.readUInt16LE(26);
  const extraLength = localHeader.readUInt16LE(28);
  const dataOffset = entry.localHeaderOffset + 30 + nameLength + extraLength;
  const compressed = Buffer.alloc(entry.compressedSize);
  await handle.read(compressed, 0, compressed.length, dataOffset);
  try {
    if (entry.method === 0) return compressed;
    if (entry.method === 8) return inflateRawSync(compressed);
  } catch {
    return null;
  }
  return null;
}

const NATURAL_COLLATOR = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

function imageFileEntries(entries: ZipFileEntry[]): ZipFileEntry[] {
  return entries
    .filter((entry) => !entry.name.endsWith('/') && IMAGE_EXTENSION.test(entry.name))
    .sort((a, b) => NATURAL_COLLATOR.compare(a.name, b.name));
}

export async function listCbzImageEntries(absolutePath: string): Promise<string[]> {
  let handle: Awaited<ReturnType<typeof open>> | undefined;
  try {
    handle = await open(absolutePath, 'r');
    const { size } = await handle.stat();
    const entries = await readFileCentralDirectory(handle, size);
    if (!entries) return [];
    return imageFileEntries(entries).map((entry) => entry.name);
  } catch {
    return [];
  } finally {
    await handle?.close();
  }
}

export async function readCbzImageEntry(
  absolutePath: string,
  index: number,
): Promise<{ name: string; data: Buffer } | null> {
  if (!Number.isSafeInteger(index) || index < 0) return null;
  let handle: Awaited<ReturnType<typeof open>> | undefined;
  try {
    handle = await open(absolutePath, 'r');
    const { size } = await handle.stat();
    const entries = await readFileCentralDirectory(handle, size);
    if (!entries) return null;
    const entry = imageFileEntries(entries)[index];
    if (!entry) return null;
    const data = await readFileEntryData(handle, entry);
    if (!data) return null;
    return { name: entry.name, data };
  } catch {
    return null;
  } finally {
    await handle?.close();
  }
}

export async function readCbzComicInfo(absolutePath: string): Promise<string | null> {
  let handle: Awaited<ReturnType<typeof open>> | undefined;
  try {
    handle = await open(absolutePath, 'r');
    const { size } = await handle.stat();
    const entries = await readFileCentralDirectory(handle, size);
    if (!entries) return null;
    const entry = entries.find(
      (candidate) => candidate.name.split('/').at(-1)?.toLowerCase() === 'comicinfo.xml',
    );
    if (!entry) return null;
    const data = await readFileEntryData(handle, entry);
    return data ? data.toString('utf8') : null;
  } catch {
    return null;
  } finally {
    await handle?.close();
  }
}
