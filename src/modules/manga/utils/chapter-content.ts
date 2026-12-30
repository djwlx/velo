import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';

import { lookup } from 'mime-types';

import { listCbzImageEntries, readCbzImageEntry } from './cbz.js';
import { resolveMangaStoredPath } from './storage.js';

const IMAGE_EXTENSION = /\.(?:jpe?g|png|webp|gif|avif|bmp)$/i;
const NATURAL_COLLATOR = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

export function isMangaImageName(name: string): boolean {
  return IMAGE_EXTENSION.test(name);
}

async function collectDirectoryImages(directory: string, prefix = ''): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const names: string[] = [];
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      names.push(...(await collectDirectoryImages(path.join(directory, entry.name), relative)));
    } else if (entry.isFile() && IMAGE_EXTENSION.test(entry.name)) {
      names.push(relative);
    }
  }
  return names;
}

export async function listChapterImageNames(storedPath: string): Promise<string[]> {
  const absolute = resolveMangaStoredPath(storedPath);
  if (!absolute) return [];
  try {
    const info = await stat(absolute);
    if (info.isFile()) return await listCbzImageEntries(absolute);
    if (!info.isDirectory()) return [];
    const names = await collectDirectoryImages(absolute);
    return names.sort((a, b) => NATURAL_COLLATOR.compare(a, b));
  } catch {
    return [];
  }
}

export async function readChapterImage(
  storedPath: string,
  index: number,
): Promise<{ name: string; data: Buffer; contentType: string } | null> {
  if (!Number.isSafeInteger(index) || index < 0) return null;
  const absolute = resolveMangaStoredPath(storedPath);
  if (!absolute) return null;
  try {
    const info = await stat(absolute);
    if (info.isFile()) {
      const entry = await readCbzImageEntry(absolute, index);
      if (!entry) return null;
      return {
        name: path.posix.basename(entry.name.replaceAll('\\', '/')),
        data: entry.data,
        contentType: lookup(entry.name) || 'image/jpeg',
      };
    }
    if (!info.isDirectory()) return null;
    const names = (await collectDirectoryImages(absolute)).sort((a, b) =>
      NATURAL_COLLATOR.compare(a, b),
    );
    const name = names[index];
    if (!name) return null;
    const data = await readFile(path.join(absolute, ...name.split('/')));
    return {
      name: path.posix.basename(name),
      data,
      contentType: lookup(name) || 'image/jpeg',
    };
  } catch {
    return null;
  }
}
