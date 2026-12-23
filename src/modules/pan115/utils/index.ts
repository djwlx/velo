import type { Client115, FileListItem } from '../../../libs/pan115/index.js';

export type TraversePage = {
  parentCid: string;
  items: FileListItem[];
};

export type TraverseOptions = {
  delayMs?: number;
};

const PAGE_SIZE = 50;

export function getPan115FileClassLabel(fileClass: string): string {
  return fileClass === 'AVI' ? '视频' : '图片';
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function fetchRecursively(
  client: Client115,
  rootCid: string,
  onRequest: (page: TraversePage) => void | Promise<void>,
  options: TraverseOptions = {},
): Promise<void> {
  const delayMs = options.delayMs ?? 0;

  const visited = new Set<string>([rootCid]);
  const queue = [rootCid];

  while (queue.length) {
    const cid = queue.shift() as string;
    const firstPage = await client.files.list({ cid, offset: 0, limit: PAGE_SIZE });
    const totalPages = Math.max(Math.ceil(firstPage.count / PAGE_SIZE), 1);
    for (let i = 0; i < totalPages; i++) {
      const page =
        i === 0
          ? firstPage
          : await client.files.list({ cid, offset: i * PAGE_SIZE, limit: PAGE_SIZE });
      for (const item of page.data) {
        if (!item.fid && !visited.has(item.cid)) {
          visited.add(item.cid);
          queue.push(item.cid);
        }
      }
      await onRequest({ parentCid: cid, items: page.data });
      if (!page.data.length) break;
      if (delayMs > 0) await sleep(delayMs);
    }
  }
}
