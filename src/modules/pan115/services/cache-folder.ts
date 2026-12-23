import type { FileItem } from '../../../libs/pan115/index.js';
import { Client115 } from '../../../libs/pan115/index.js';
import { getConfigValue } from '../../config/service.js';
import { ConfigKey } from '../../config/types.js';
import { bulkUpsertFiles } from '../repositories/files.js';
import { fetchRecursively, getPan115FileClassLabel } from '../utils/index.js';

type Pan115FolderProgress = {
  total: number;
  message: string;
};

type Pan115FolderResult = {
  cachedFiles: number;
};

export async function cachePan115Folder(
  input: { fileClass: string; cid: string; name?: string; delayMs: number },
  onProgress?: (progress: Pan115FolderProgress) => void,
): Promise<Pan115FolderResult> {
  const cookie = getConfigValue(ConfigKey.cookie115);
  if (!cookie) throw new Error('未配置 115 Cookie');
  const client = new Client115({ cookie });
  const label = getPan115FileClassLabel(input.fileClass);
  const prefix = input.name ? `${input.name}：` : '';
  let total = 0;

  onProgress?.({ total, message: `${prefix}开始扫描目录 ${input.cid}` });
  await fetchRecursively(
    client,
    input.cid,
    ({ parentCid, items }) => {
      const matched = items.filter(
        (item): item is FileItem =>
          typeof item.fid === 'string' &&
          item.class === input.fileClass &&
          Boolean(item.pc),
      );
      const rows = matched.map((item) => ({
        pc_code: item.pc,
        class: input.fileClass,
        cid: parentCid,
        name: item.n,
        size_bytes: item.fid ? item.s : 0,
        cached_at: new Date(),
      }));
      total += rows.length;
      bulkUpsertFiles(rows);
      onProgress?.({ total, message: `${prefix}已缓存 ${total} 个${label}` });
    },
    { delayMs: input.delayMs },
  );

  return { cachedFiles: total };
}
