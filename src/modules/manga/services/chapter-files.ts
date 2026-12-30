import path from 'node:path';

import {
  listMangaRowsByLocalSeries,
  updateMangaChapterOrder,
  updateMangaChapterState,
} from '../repositories/library.js';
import {
  buildMangaChapterPath,
  mangaLocalFileExists,
  moveMangaLocalFile,
} from '../utils/storage.js';

type PendingMove = {
  chapterId: number;
  from: string;
  to: string;
  temp?: string;
};

export async function normalizeMangaLibraryChapterOrder(localSeriesId: string): Promise<void> {
  const rows = listMangaRowsByLocalSeries(localSeriesId);
  if (!rows.length) return;
  const needsOrder = rows.some((row, index) => row.chapterIndex !== index + 1);
  if (needsOrder) {
    updateMangaChapterOrder(
      localSeriesId,
      rows.map((row) => row.id),
    );
  }

  const moves: PendingMove[] = [];
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index]!;
    if (!row.localPath) continue;
    // 本地导入的章节保持原文件名，不因排序自动重命名。
    if (row.origin === 'local' || row.provider === 'local') continue;
    const nextIndex = index + 1;
    const directory = path.posix.dirname(row.localPath);
    const nextLocalPath = buildMangaChapterPath(
      directory,
      nextIndex,
      row.chapterTitle || `第${nextIndex}话`,
    );
    if (nextLocalPath === row.localPath) continue;
    if (!mangaLocalFileExists(row.localPath)) {
      updateMangaChapterState(row.id, { localPath: nextLocalPath });
      continue;
    }
    moves.push({ chapterId: row.id, from: row.localPath, to: nextLocalPath });
  }
  if (!moves.length) return;

  const stamp = Date.now();
  for (const move of moves) {
    const directory = path.posix.dirname(move.from);
    const temp = `${directory}/.__manga_reindex_${move.chapterId}_${stamp}.cbz`;
    const moved = await moveMangaLocalFile(move.from, temp);
    if (moved) move.temp = temp;
  }
  for (const move of moves) {
    if (!move.temp) {
      updateMangaChapterState(move.chapterId, { localPath: move.from });
      continue;
    }
    const moved = await moveMangaLocalFile(move.temp, move.to);
    if (moved) {
      updateMangaChapterState(move.chapterId, { localPath: move.to });
    } else {
      const restored = await moveMangaLocalFile(move.temp, move.from);
      updateMangaChapterState(move.chapterId, {
        localPath: restored ? move.from : move.temp,
      });
    }
  }
}
