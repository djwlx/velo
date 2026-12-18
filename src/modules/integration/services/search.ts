import { ErrorCode } from '@velo/shared';

import type { MessageKey } from '../../../i18n/index.js';
import { cachedRowToSearchItem, listCachedPics } from '../repositories/external-files.js';
import type { CachedPicSearchItem } from '../repositories/external-files.js';
import { parsePicSearchQuery } from '../schema.js';

export type PicSearchServiceResult =
  | {
      ok: true;
      data: {
        items: CachedPicSearchItem[];
        total: number;
        page: number;
        pageSize: number;
      };
    }
  | {
      ok: false;
      status: 400;
      code: ErrorCode;
      message: MessageKey;
    };

export function searchCachedPics(input: {
  category?: string;
  keyword?: string;
  provider?: string;
  page?: string;
  pageSize?: string;
}): PicSearchServiceResult {
  const parsed = parsePicSearchQuery(input);
  if (!parsed.ok) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: parsed.message,
    };
  }

  const { rows, total } = listCachedPics(parsed.value);
  return {
    ok: true,
    data: {
      items: rows.map(cachedRowToSearchItem),
      total,
      page: parsed.value.page,
      pageSize: parsed.value.pageSize,
    },
  };
}
