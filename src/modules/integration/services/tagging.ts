import { ErrorCode } from '@velo/shared';

import type { MessageKey } from '../../../i18n/index.js';
import { rootLogger } from '../../../libs/logger.js';
import { createAiChatCompletion } from '../../ai/provider.js';
import type { AiChatContentPart, AiProviderConfig } from '../../ai/provider.js';
import { getAiProviderConfig } from '../../ai/service.js';
import { findPicProvider } from '../providers/index.js';
import {
  getExternalFileById,
  listExternalFileRowsByDateRange,
  listExternalFileRowsBySeries,
  updateExternalFileAiTagsById,
  updateExternalFileAiTagsBySeries,
} from '../repositories/external-files.js';
import type { CachedPicRow } from '../repositories/external-files.js';
import { listTagNames } from '../tag-library/index.js';
import { isValidDateString } from '../utils/cache-dates.js';
import { shuffled } from '../utils/providers.js';
import { ensureExternalFileLocal } from './external-file.js';
import { readLocalImage } from './local-files.js';
import {
  createTaskBatch,
  hasActiveTask,
  summarizeTaskBatch,
} from '../../task/service.js';
import { isTerminalTaskStatus, TASK_TYPE } from '../../task/types.js';
import type { PicTagFolderExtra, TaskDto } from '../../task/types.js';

export type PicTagJob = {
  id: string;
  provider: string;
  state: 'running' | 'done' | 'failed';
  startDate: string;
  endDate: string;
  totalFolders: number;
  processedFolders: number;
  taggedFolders: number;
  failedFolders: number;
  currentFolder: string | null;
  currentStep: string | null;
  startedAt: number;
  finishedAt?: number;
  error?: string;
};

export type StartPicTaggingResult =
  | { ok: true; job: PicTagJob }
  | {
      ok: false;
      status: 400 | 404 | 409;
      code: ErrorCode;
      message: MessageKey;
    };

export type TaggingSeriesInput = {
  provider: string;
  seriesId: string;
  rowId?: number;
  title?: string;
};

export type TaggingCollection = {
  provider: string;
  seriesId: string;
  rowId?: number;
  title: string;
};

export type TaggingCollectionQuery = {
  provider: string;
  startDate: string;
  endDate: string;
  folders?: Array<{ provider: string; seriesId: string }>;
};

type PreparedSeries = {
  source: string;
  seriesId: string;
  title: string;
  rows: CachedPicRow[];
};

const TAG_SAMPLE_IMAGES = 4;
const TAG_MAX_COUNT = 8;
const TAG_AI_TIMEOUT_MS = 90_000;
const TAG_AI_MAX_TOKENS = 2048;
const TAG_TASK_TYPES = [TASK_TYPE.picTagFolder] as const;

const TAG_SYSTEM_PROMPT = `你是一个成人向图片合集的标签整理助手。你会看到同一合集中随机抽取的若干张图片，请根据这些图片为整个合集生成标签。

必须严格只输出一个 JSON 对象，不要输出 Markdown 代码块、解释或额外文字，固定格式：
{"tags":["中文标签1","中文标签2"]}

要求：
1. 只输出简体中文标签，不要输出英文、日文或完整句子。
2. 为整个合集提炼 3 到 ${TAG_MAX_COUNT} 个最能概括内容的标签，最多 ${TAG_MAX_COUNT} 个，自动去重。
3. 标签尽量简短（2 到 8 个汉字），优先使用词表中的标签；词表没有覆盖的明确特征也可以补充简洁中文标签。
4. 允许并鼓励在明确可见时使用成人向标签，风格参考 E-Hentai 标签分类和常见中文译名。
5. 不要推测真人身份，不要编造图片中不可见的内容。
6. tags 数组中的每一项必须是字符串。

参考词表：${listTagNames().join('、')}`;

function mapTagJob(batchId: string, tasks: TaskDto[], fallbackProvider = ''): PicTagJob {
  const firstExtra = tasks[0]?.extra as Partial<PicTagFolderExtra> | undefined;
  const running = tasks.find((task) => task.status === 'running');
  const runningTitle = running?.extra.title;
  const currentFolder = running
    ? typeof runningTitle === 'string'
      ? runningTitle
      : running.title
    : null;
  const summary = summarizeTaskBatch(tasks);

  return {
    id: batchId,
    provider: fallbackProvider || firstExtra?.provider || 'multiple',
    state: summary.state,
    startDate: firstExtra?.startDate ?? '',
    endDate: firstExtra?.endDate ?? '',
    totalFolders: tasks.length,
    processedFolders: tasks.filter((task) => isTerminalTaskStatus(task.status)).length,
    taggedFolders: tasks.filter((task) => task.status === 'done').length,
    failedFolders: tasks.filter((task) => task.status === 'failed').length,
    currentFolder,
    currentStep:
      running?.progress.message ||
      (tasks.some((task) => task.status === 'pending') ? '准备中' : null),
    startedAt: summary.startedAt,
    ...(summary.finishedAt !== null ? { finishedAt: summary.finishedAt } : {}),
    ...(summary.error ? { error: summary.error } : {}),
  };
}

function buildPreparedSeries(
  providerKey: string,
  startDate: string,
  endDate: string,
): PreparedSeries[] {
  const rows = listExternalFileRowsByDateRange([providerKey], startDate, endDate);
  if (!rows.length) return [];

  const groups = new Map<string, { source: string; seriesId: string; rows: CachedPicRow[] }>();
  for (const row of rows) {
    const key = row.seriesId
      ? `${row.source}\u0000${row.seriesId}`
      : `${row.source}\u0000id:${row.id}`;
    const existing = groups.get(key);
    if (existing) existing.rows.push(row);
    else groups.set(key, { source: row.source, seriesId: row.seriesId, rows: [row] });
  }

  return [...groups.values()].map((group) => {
    const seriesRows = group.seriesId
      ? (() => {
          const fullRows = listExternalFileRowsBySeries(group.source, group.seriesId);
          return fullRows.length ? fullRows : group.rows;
        })()
      : group.rows;
    const title =
      seriesRows.find((row) => row.title.trim())?.title.trim() ||
      group.seriesId ||
      `#${seriesRows[0]?.id ?? ''}`;
    return {
      source: group.source,
      seriesId: group.seriesId,
      title,
      rows: seriesRows,
    };
  });
}

export function collectTaggingCollections(query: TaggingCollectionQuery): TaggingCollection[] {
  if (query.folders?.length) {
    const collections: TaggingCollection[] = [];
    for (const folder of query.folders) {
      const provider = findPicProvider(folder.provider);
      if (!provider) continue;
      const rows = listExternalFileRowsBySeries(provider.key, folder.seriesId);
      if (!rows.length) continue;
      const title = rows.find((row) => row.title.trim())?.title.trim() || folder.seriesId;
      collections.push({ provider: provider.key, seriesId: folder.seriesId, title });
    }
    return collections;
  }

  return buildPreparedSeries(query.provider, query.startDate, query.endDate).map((series) => {
    const firstRow = series.rows[0];
    return {
      provider: series.source,
      seriesId: series.seriesId,
      ...(series.seriesId || !firstRow ? {} : { rowId: firstRow.id }),
      title: series.title,
    };
  });
}

function resolveTaggingSeries(input: TaggingSeriesInput): PreparedSeries {
  let rows: CachedPicRow[] = [];
  if (input.seriesId) {
    rows = listExternalFileRowsBySeries(input.provider, input.seriesId);
  } else if (
    typeof input.rowId === 'number' &&
    Number.isSafeInteger(input.rowId) &&
    input.rowId > 0
  ) {
    const row = getExternalFileById(input.rowId);
    if (row && row.source === input.provider) rows = [row];
  }
  if (!rows.length) throw new Error('合集不存在或已被删除');
  const title =
    input.title?.trim() ||
    rows.find((row) => row.title.trim())?.title.trim() ||
    input.seriesId ||
    `#${rows[0]?.id ?? ''}`;
  return {
    source: input.provider,
    seriesId: input.seriesId,
    title,
    rows,
  };
}

function parseAiTags(text: string): string[] | null {
  const trimmed = text.trim();
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  const candidate = start >= 0 && end > start ? trimmed.slice(start, end + 1) : trimmed;
  let parsed: unknown;
  try {
    parsed = JSON.parse(candidate);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const rawTags = (parsed as { tags?: unknown }).tags;
  if (!Array.isArray(rawTags)) return null;

  const tags: string[] = [];
  const seen = new Set<string>();
  for (const item of rawTags) {
    if (typeof item !== 'string') continue;
    const tag = item.trim().replace(/^#+/, '').replace(/\s+/g, ' ');
    if (!tag || tag.length > 30 || !/[\u4e00-\u9fff]/.test(tag)) continue;
    if (seen.has(tag)) continue;
    seen.add(tag);
    tags.push(tag);
    if (tags.length >= TAG_MAX_COUNT) break;
  }
  return tags.length ? tags : null;
}

async function buildImageMessageParts(
  localRows: CachedPicRow[],
  title: string,
): Promise<AiChatContentPart[] | null> {
  const parts: AiChatContentPart[] = [
    {
      type: 'text',
      text: `请为合集「${title}」生成中文标签，最多 ${TAG_MAX_COUNT} 个。`,
    },
  ];
  const sampledRows = shuffled(localRows).slice(0, TAG_SAMPLE_IMAGES);
  for (const row of sampledRows) {
    if (!row.localPath) continue;
    try {
      const local = await readLocalImage(row.localPath);
      if (!local) continue;
      const bytes = new Uint8Array(await new Response(local.body).arrayBuffer());
      if (!bytes.length) continue;
      const contentType = row.mimeType || local.contentType || 'image/jpeg';
      parts.push({
        type: 'image_url',
        image_url: {
          url: `data:${contentType};base64,${Buffer.from(bytes).toString('base64')}`,
        },
      });
    } catch (error) {
      rootLogger.warn({ err: error, fileId: row.id }, 'tagging sample image read failed');
    }
  }
  return parts.length > 1 ? parts : null;
}

async function tagSeriesWithAi(
  title: string,
  localRows: CachedPicRow[],
  aiConfig: AiProviderConfig,
): Promise<string[] | null> {
  const userParts = await buildImageMessageParts(localRows, title);
  if (!userParts) return null;

  const messages = [
    { role: 'system' as const, content: TAG_SYSTEM_PROMPT },
    { role: 'user' as const, content: userParts },
  ];
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const result = await createAiChatCompletion(aiConfig, messages, {
      timeoutMs: TAG_AI_TIMEOUT_MS,
      temperature: 0.2,
      maxTokens: TAG_AI_MAX_TOKENS,
    });
    if (!result.ok) {
      rootLogger.warn({ attempt, title, error: result.error }, 'tagging ai completion failed');
      continue;
    }
    const tags = parseAiTags(result.text);
    if (tags) return tags;
    rootLogger.warn(
      { attempt, title, response: result.text.slice(0, 500) },
      'tagging ai returned invalid tags',
    );
  }
  return null;
}

async function tagPreparedSeries(
  series: PreparedSeries,
  onStep?: (step: string) => void,
): Promise<string[]> {
  const aiConfig = getAiProviderConfig();
  if (!aiConfig) throw new Error('请先配置 AI 提供商');

  onStep?.('缓存图片到本地');
  const localRows: CachedPicRow[] = [];
  for (const row of series.rows) {
    try {
      localRows.push(await ensureExternalFileLocal(row));
    } catch (error) {
      rootLogger.warn(
        { err: error, fileId: row.id, title: series.title },
        'tagging cache image failed',
      );
    }
  }
  if (!localRows.length) throw new Error('没有可用的本地图片');

  onStep?.('AI 分析图片');
  const tags = await tagSeriesWithAi(series.title, localRows, aiConfig);
  if (!tags) throw new Error('AI 未返回有效标签');

  onStep?.('更新合集标签');
  const updated = series.seriesId
    ? updateExternalFileAiTagsBySeries(series.source, series.seriesId, tags)
    : updateExternalFileAiTagsById(series.rows[0]?.id ?? 0, tags);
  if (!updated) throw new Error('没有更新到合集记录');

  rootLogger.info(
    { provider: series.source, seriesId: series.seriesId, tags },
    'tagging series done',
  );
  return tags;
}

export async function tagSeriesFolder(
  input: TaggingSeriesInput,
  onStep?: (step: string) => void,
): Promise<string[]> {
  const series = resolveTaggingSeries(input);
  return tagPreparedSeries(series, onStep);
}

export function startPicTagging(input: {
  provider?: string;
  startDate?: string;
  endDate?: string;
}): StartPicTaggingResult {
  const rawProvider = input.provider?.trim();
  if (!rawProvider) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'invalidProvider',
    };
  }
  const provider = findPicProvider(rawProvider);
  if (!provider) {
    return {
      ok: false,
      status: 404,
      code: ErrorCode.ResourceNotFound,
      message: 'invalidProvider',
    };
  }
  const startDate = input.startDate?.trim() ?? '';
  const endDate = input.endDate?.trim() ?? '';
  if (!isValidDateString(startDate) || !isValidDateString(endDate) || startDate > endDate) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'tagDateRangeInvalid',
    };
  }
  const aiConfig = getAiProviderConfig();
  if (!aiConfig) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ConfigurationMissing,
      message: 'aiConfigMissing',
    };
  }
  if (hasActiveTask(TAG_TASK_TYPES)) {
    return {
      ok: false,
      status: 409,
      code: ErrorCode.ResourceConflict,
      message: 'tagJobRunning',
    };
  }
  const collections = collectTaggingCollections({
    provider: provider.key,
    startDate,
    endDate,
  });
  if (!collections.length) {
    return {
      ok: false,
      status: 404,
      code: ErrorCode.ResourceNotFound,
      message: 'taggingFoldersNotFound',
    };
  }

  const batch = createTaskBatch({
    scope: provider.key,
    tasks: collections.map((collection) => ({
      type: TASK_TYPE.picTagFolder,
      title: `打标签：${collection.title}`,
      extra: {
        provider: collection.provider,
        seriesId: collection.seriesId,
        ...(collection.seriesId || !collection.rowId ? {} : { rowId: collection.rowId }),
        title: collection.title,
        startDate,
        endDate,
      },
    })),
  });
  return { ok: true, job: mapTagJob(batch.batchId, batch.tasks, provider.key) };
}

export function startPicTaggingFolders(input: {
  folders?: Array<{ provider?: string; seriesId?: string }>;
}): StartPicTaggingResult {
  const rawFolders = input.folders;
  if (!Array.isArray(rawFolders) || !rawFolders.length) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'invalidRequest',
    };
  }
  const unique = new Map<string, { provider: string; seriesId: string }>();
  for (const item of rawFolders) {
    if (!item || typeof item !== 'object') {
      return {
        ok: false,
        status: 400,
        code: ErrorCode.ValidationFailed,
        message: 'invalidRequest',
      };
    }
    const provider = findPicProvider(typeof item.provider === 'string' ? item.provider : '');
    if (!provider) {
      return {
        ok: false,
        status: 400,
        code: ErrorCode.ValidationFailed,
        message: 'invalidProvider',
      };
    }
    const seriesId = typeof item.seriesId === 'string' ? item.seriesId.trim() : '';
    if (!seriesId || seriesId.length > 500) {
      return {
        ok: false,
        status: 400,
        code: ErrorCode.ValidationFailed,
        message: 'invalidRequest',
      };
    }
    unique.set(`${provider.key}\u0000${seriesId}`, {
      provider: provider.key,
      seriesId,
    });
  }
  if (unique.size > 200) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'invalidRequest',
    };
  }
  const aiConfig = getAiProviderConfig();
  if (!aiConfig) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ConfigurationMissing,
      message: 'aiConfigMissing',
    };
  }
  if (hasActiveTask(TAG_TASK_TYPES)) {
    return {
      ok: false,
      status: 409,
      code: ErrorCode.ResourceConflict,
      message: 'tagJobRunning',
    };
  }

  const folders = [...unique.values()];
  const providerKeys = new Set(folders.map((folder) => folder.provider));
  const providerKey = providerKeys.size === 1 ? ([...providerKeys][0] as string) : 'multiple';
  const collections = collectTaggingCollections({
    provider: providerKey,
    startDate: '',
    endDate: '',
    folders,
  });
  if (!collections.length) {
    return {
      ok: false,
      status: 404,
      code: ErrorCode.ResourceNotFound,
      message: 'taggingFoldersNotFound',
    };
  }

  const batch = createTaskBatch({
    scope: providerKey,
    tasks: collections.map((collection) => ({
      type: TASK_TYPE.picTagFolder,
      title: `打标签：${collection.title}`,
      extra: {
        provider: collection.provider,
        seriesId: collection.seriesId,
        ...(collection.seriesId || !collection.rowId ? {} : { rowId: collection.rowId }),
        title: collection.title,
        startDate: '',
        endDate: '',
      },
    })),
  });
  return { ok: true, job: mapTagJob(batch.batchId, batch.tasks, providerKey) };
}
