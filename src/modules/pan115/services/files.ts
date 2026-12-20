import { ErrorCode } from '@velo/shared';
import type { Handler } from 'hono';

import { Client115 } from '../../../libs/pan115/index.js';
import { fail, success } from '../../../utils/response.js';
import { buildContentDisposition } from '../../../utils/string.js';
import { deleteCachedFiles } from '../repositories/files.js';
import type { Pan115Env } from '../types.js';
import { getBrowserPreviewContentType } from '../utils/file-preview.js';
import { is115LocalProxyEnabled, redirectTo115 } from './download.js';

const DEFAULT_PAGE = 1;
const DEFAULT_PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 200;
const MAX_DELETE_ITEMS = 500;
const FILE_ID_PATTERN = /^\d{1,64}$/;
const PICK_CODE_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

const parsePositiveInteger = (value: string | undefined, fallback: number): number | undefined => {
  if (value === undefined || value === '') return fallback;
  if (!/^\d+$/.test(value)) return undefined;

  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 1 ? parsed : undefined;
};

export const getFiles: Handler<Pan115Env> = async (c) => {
  const cid = c.req.param('cid')?.trim() ?? '';

  const page = parsePositiveInteger(c.req.query('page'), DEFAULT_PAGE);
  const pageSize = parsePositiveInteger(c.req.query('pageSize'), DEFAULT_PAGE_SIZE);
  if (page === undefined || pageSize === undefined || pageSize > MAX_PAGE_SIZE) {
    return c.json(fail('pageRange', ErrorCode.ValidationFailed, { max: MAX_PAGE_SIZE }), 400);
  }

  try {
    const client = new Client115({
      cookie: c.get('cookie115'),
      userAgent: c.req.header('User-Agent'),
    });
    const offset = (page - 1) * pageSize;
    if (!Number.isSafeInteger(offset)) {
      return c.json(fail('pageTooLarge', ErrorCode.ValidationFailed), 400);
    }
    const result = await client.files.list({ cid, offset, limit: pageSize });

    const items = result.data.map((item) => ({
      id: item.fid ?? item.cid,
      cid: item.cid,
      name: item.n,
      pickCode: item.pc || null,
      isDirectory: !item.fid,
      type: item.class || null,
      size: item.fid ? item.s : 0,
      previewable: Boolean(item.fid) && getBrowserPreviewContentType(item.n) !== undefined,
    }));

    const path = (result.path ?? []).map((item) => ({
      cid: item.cid,
      name: item.name,
    }));

    return c.json(
      success({
        cid,
        page,
        pageSize,
        total: result.count,
        path,
        items,
      }),
    );
  } catch (error) {
    c.get('logger').error(
      { error: error instanceof Error ? error.message : 'unknown error', cid },
      '115 file list failed',
    );
    return c.json(fail('fetch115FilesFailed', ErrorCode.ExternalServiceFailed), 502);
  }
};

type DeleteFilesRequest = {
  ids: string[];
  pickCodes: string[];
  cids: string[];
};

const parseStringList = (value: unknown, pattern: RegExp): string[] | undefined => {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > MAX_DELETE_ITEMS) return undefined;

  const values = value.map((item) => (typeof item === 'string' ? item.trim() : ''));
  if (values.some((item) => !pattern.test(item))) return undefined;

  return [...new Set(values)];
};

export function parseDeleteFilesRequest(body: unknown): DeleteFilesRequest | undefined {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return undefined;

  const payload = body as { ids?: unknown; pickCodes?: unknown; cids?: unknown };
  const ids = parseStringList(payload.ids, FILE_ID_PATTERN);
  const pickCodes = parseStringList(payload.pickCodes, PICK_CODE_PATTERN);
  const cids = parseStringList(payload.cids, FILE_ID_PATTERN);

  if (!ids || !pickCodes || !cids || ids.length === 0) return undefined;

  return { ids, pickCodes, cids };
}

export const deleteFiles: Handler<Pan115Env> = async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json(fail('invalidRequest', ErrorCode.InvalidRequest), 400);
  }

  const parsed = parseDeleteFilesRequest(body);
  if (!parsed) {
    return c.json(fail('invalidRequest', ErrorCode.InvalidRequest), 400);
  }

  try {
    const client = new Client115({
      cookie: c.get('cookie115'),
      userAgent: c.req.header('User-Agent'),
    });
    await client.files.delete({ fileIds: parsed.ids });
  } catch (error) {
    c.get('logger').error(
      { error: error instanceof Error ? error.message : 'unknown error', ids: parsed.ids },
      '115 file delete failed',
    );
    return c.json(fail('delete115FileFailed', ErrorCode.ExternalServiceFailed), 502);
  }

  try {
    deleteCachedFiles(parsed.pickCodes, parsed.cids);
  } catch (error) {
    // 115 已经删除成功，缓存清理失败不应让整个请求失败。
    c.get('logger').error(
      { error: error instanceof Error ? error.message : 'unknown error' },
      '115 file cache cleanup failed',
    );
  }

  return c.json(success({ deleted: parsed.ids.length }));
};

const normalizeRequestedFileName = (value: string | undefined): string | undefined => {
  const normalized = value
    ?.replaceAll('\\', '/')
    .split('/')
    .at(-1)
    // oxlint-disable-next-line no-control-regex -- Remove control characters from requested filenames.
    ?.replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, 255);
  return normalized || undefined;
};

export const getFile: Handler<Pan115Env> = async (c) => {
  const pickCode = c.req.param('pickCode')?.trim() ?? '';
  if (!pickCode) {
    return c.json(fail('pickCodeRequired', ErrorCode.ValidationFailed), 400);
  }

  try {
    const client = new Client115({
      cookie: c.get('cookie115'),
      userAgent: c.req.header('User-Agent'),
    });
    const fileInfo = await client.download.getUrl({ pickCode });
    const fileName = normalizeRequestedFileName(c.req.query('name')) ?? fileInfo.file_name;
    const previewContentType = getBrowserPreviewContentType(fileName);
    // 可预览文件始终经服务端转发，确保响应头为 inline，避免 115 直链触发下载。
    if (!is115LocalProxyEnabled() && !previewContentType) {
      return redirectTo115(c, fileInfo.url);
    }

    const range = c.req.header('Range');
    const headers: Record<string, string> = {
      'User-Agent': client.userAgent,
      Referer: 'https://115.com/',
    };
    if (range) headers.Range = range;
    const response = await fetch(fileInfo.url, { headers });

    if (!response.ok || !response.body) {
      return c.json(fail('download115FileFailed', ErrorCode.ExternalServiceFailed), 502);
    }

    const dispositionType = previewContentType ? 'inline' : 'attachment';
    const upstreamLength = response.headers.get('Content-Length') ?? String(fileInfo.file_size);

    return new Response(response.body, {
      status: response.status,
      headers: {
        'Accept-Ranges': response.headers.get('Accept-Ranges') ?? 'bytes',
        'Cache-Control': 'private, no-store',
        'Content-Type': previewContentType ?? fileInfo.mime,
        'Content-Length': upstreamLength,
        'Content-Disposition': buildContentDisposition(fileName, dispositionType),
        ...(response.status === 206 && response.headers.get('Content-Range')
          ? { 'Content-Range': response.headers.get('Content-Range')! }
          : {}),
      },
    });
  } catch (error) {
    c.get('logger').error(
      { error: error instanceof Error ? error.message : 'unknown error' },
      '115 file download failed',
    );
    return c.json(fail('download115FileFailed', ErrorCode.ExternalServiceFailed), 502);
  }
};
