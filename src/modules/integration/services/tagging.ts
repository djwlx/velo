import { randomUUID } from 'node:crypto';

import { ErrorCode } from '@velo/shared';

import type { MessageKey } from '../../../i18n/index.js';
import { isRunning, runExclusive } from '../../../libs/async-lock.js';
import { rootLogger } from '../../../libs/logger.js';
import { createAiChatCompletion } from '../../ai/provider.js';
import type { AiChatContentPart, AiProviderConfig } from '../../ai/provider.js';
import { getAiProviderConfig } from '../../ai/service.js';
import { isValidDateString } from '../cache-dates.js';
import { findPicProvider } from '../providers/index.js';
import { shuffled } from '../providers/utils.js';
import {
  listExternalFileRowsByDateRange,
  listExternalFileRowsBySeries,
  updateExternalFileAiTagsById,
  updateExternalFileAiTagsBySeries,
} from '../repositories/external-files.js';
import type { CachedPicRow } from '../repositories/external-files.js';
import { ensureExternalFileLocal } from './external-file.js';
import { readLocalImage } from './local-files.js';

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
const TAG_JOB_LOCK_KEY = 'integration-pic-tag';

const AI_TAGGING_VOCABULARY = [
  '长发',
  '短发',
  '双马尾',
  '眼镜',
  '兽耳',
  '巨乳',
  '贫乳',
  '长腿',
  '丝袜',
  '连裤袜',
  '女仆装',
  '校服',
  '制服',
  '护士装',
  '修女装',
  '和服',
  '旗袍',
  '泳装',
  '比基尼',
  '死库水',
  '婚纱',
  '兔女郎',
  '运动服',
  '情趣内衣',
  '高跟鞋',
  '纹身',
  '深色皮肤',
  '熟女',
  '少女',
  '写真',
  '角色扮演',
  '全彩',
  '无码',
  '有码',
  '动漫',
  '三维',
  '单人',
  '多人',
  '室内',
  '户外',
  '夜景',
  '沙滩',
  '泳池',
  '浴室',
  '性交',
  '口交',
  '乳交',
  '足交',
  '肛交',
  '自慰',
  '百合',
  '扶她',
  '触手',
  '调教',
  '束缚',
  '露出',
  '群交',
  '颜射',
  '内射',
  '潮吹',
  '背德',
  '睡奸',
];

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

参考词表：${AI_TAGGING_VOCABULARY.join('、')}`;

const tagJobs = new Map<string, PicTagJob>();
const tagJobsById = new Map<string, PicTagJob>();

export function getTagJob(providerKey: string): PicTagJob | null {
  const job = tagJobs.get(providerKey);
  return job ? { ...job } : null;
}

export function getTagJobById(jobId: string): PicTagJob | null {
  const job = tagJobsById.get(jobId);
  return job ? { ...job } : null;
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

async function runTaggingJob(
  seriesList: PreparedSeries[],
  job: PicTagJob,
  aiConfig: AiProviderConfig,
): Promise<void> {
  for (const series of seriesList) {
    job.currentFolder = series.title;
    try {
      job.currentStep = '缓存图片到本地';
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

      job.currentStep = 'AI 分析图片';
      const tags = await tagSeriesWithAi(series.title, localRows, aiConfig);
      if (!tags) throw new Error('AI 未返回有效标签');

      job.currentStep = '更新合集标签';
      const updated = series.seriesId
        ? updateExternalFileAiTagsBySeries(series.source, series.seriesId, tags)
        : updateExternalFileAiTagsById(series.rows[0]?.id ?? 0, tags);
      if (!updated) throw new Error('没有更新到合集记录');
      job.taggedFolders += 1;
      rootLogger.info(
        { provider: series.source, seriesId: series.seriesId, tags },
        'tagging series done',
      );
    } catch (error) {
      job.failedFolders += 1;
      rootLogger.warn(
        { err: error, provider: series.source, seriesId: series.seriesId, title: series.title },
        'tagging series failed',
      );
    } finally {
      job.processedFolders += 1;
    }
  }
}

function launchTaggingJob(
  job: PicTagJob,
  seriesList: PreparedSeries[],
  aiConfig: AiProviderConfig,
): void {
  tagJobsById.set(job.id, job);
  void runExclusive(async () => {
    try {
      await runTaggingJob(seriesList, job, aiConfig);
      job.state = 'done';
      job.currentFolder = null;
      job.currentStep = null;
      job.finishedAt = Date.now();
      rootLogger.info(
        {
          provider: job.provider,
          totalFolders: job.totalFolders,
          taggedFolders: job.taggedFolders,
          failedFolders: job.failedFolders,
        },
        'pic tagging job done',
      );
    } catch (error) {
      job.state = 'failed';
      job.error = error instanceof Error ? error.message : String(error);
      job.currentFolder = null;
      job.currentStep = null;
      job.finishedAt = Date.now();
      rootLogger.error({ err: error, provider: job.provider }, 'pic tagging job failed');
    }
  }, TAG_JOB_LOCK_KEY);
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
  const seriesList = buildPreparedSeries(provider.key, startDate, endDate);
  if (!seriesList.length) {
    return {
      ok: false,
      status: 404,
      code: ErrorCode.ResourceNotFound,
      message: 'taggingFoldersNotFound',
    };
  }
  if (isRunning(TAG_JOB_LOCK_KEY)) {
    return {
      ok: false,
      status: 409,
      code: ErrorCode.ResourceConflict,
      message: 'tagJobRunning',
    };
  }

  const job: PicTagJob = {
    id: randomUUID(),
    provider: provider.key,
    state: 'running',
    startDate,
    endDate,
    totalFolders: seriesList.length,
    processedFolders: 0,
    taggedFolders: 0,
    failedFolders: 0,
    currentFolder: null,
    currentStep: '准备中',
    startedAt: Date.now(),
  };
  tagJobs.set(provider.key, job);
  launchTaggingJob(job, seriesList, aiConfig);
  return { ok: true, job: { ...job } };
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
  const unique = new Map<string, { providerKey: string; seriesId: string }>();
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
      providerKey: provider.key,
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
  const seriesList: PreparedSeries[] = [];
  const providerKeys = new Set<string>();
  for (const folder of unique.values()) {
    const rows = listExternalFileRowsBySeries(folder.providerKey, folder.seriesId);
    if (!rows.length) continue;
    const title = rows.find((row) => row.title.trim())?.title.trim() || folder.seriesId;
    seriesList.push({
      source: folder.providerKey,
      seriesId: folder.seriesId,
      title,
      rows,
    });
    providerKeys.add(folder.providerKey);
  }
  if (!seriesList.length) {
    return {
      ok: false,
      status: 404,
      code: ErrorCode.ResourceNotFound,
      message: 'taggingFoldersNotFound',
    };
  }
  if (isRunning(TAG_JOB_LOCK_KEY)) {
    return {
      ok: false,
      status: 409,
      code: ErrorCode.ResourceConflict,
      message: 'tagJobRunning',
    };
  }

  const job: PicTagJob = {
    id: randomUUID(),
    provider: providerKeys.size === 1 ? ([...providerKeys][0] as string) : 'multiple',
    state: 'running',
    startDate: '',
    endDate: '',
    totalFolders: seriesList.length,
    processedFolders: 0,
    taggedFolders: 0,
    failedFolders: 0,
    currentFolder: null,
    currentStep: '准备中',
    startedAt: Date.now(),
  };
  launchTaggingJob(job, seriesList, aiConfig);
  return { ok: true, job: { ...job } };
}
