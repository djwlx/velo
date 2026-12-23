import { ErrorCode } from '@velo/shared';

import type { MessageKey } from '../../../i18n/index.js';
import { rootLogger } from '../../../libs/logger.js';
import { getConfigValue, setConfigValue } from '../../config/service.js';
import { ConfigKey } from '../../config/types.js';
import { sendAutoUpdateSuccessMail } from '../../mail/services/notifications.js';
import { findPicProvider, picProviders } from '../providers/index.js';
import {
  sendAutoUpdateFailureMessage,
  sendAutoUpdateMessageNotification,
} from './auto-update-message.js';
import { startProviderCache, waitForProviderCacheTask } from './cache.js';

export type AutoUpdateStatus = {
  enabled: boolean;
  mailNotify: boolean;
  messageNotify: boolean;
  providers: string[];
  lastRunAt: number | null;
  nextRunAt: number | null;
  running: boolean;
};

export type AutoUpdateMutationResult =
  | { ok: true; status: AutoUpdateStatus }
  | {
      ok: false;
      status: 400 | 409;
      code: ErrorCode;
      message: MessageKey;
    };

export type AutoUpdateRunResult =
  | {
      ok: true;
      data: {
        providers: string[];
        lastRunAt: number;
        nextRunAt: number | null;
      };
    }
  | {
      ok: false;
      status: 400 | 409;
      code: ErrorCode;
      message: MessageKey;
    };

type StoredAutoUpdateState = {
  lastRunAt?: number | null;
  nextRunAt?: number | null;
};

const AUTO_UPDATE_SCHEDULE_HOUR = 12;
const AUTO_UPDATE_CACHE_LIMIT = 100;
const AUTO_UPDATE_TICK_MS = 3 * 60 * 60 * 1000;
const VALID_PROVIDER_KEYS = new Set(picProviders.map((provider) => provider.key));

let autoUpdateRunning = false;
let schedulerStarted = false;

function readState(): StoredAutoUpdateState {
  const raw = getConfigValue(ConfigKey.picAutoUpdateState);
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const record = parsed as Record<string, unknown>;
    const readTime = (value: unknown) =>
      typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
    return {
      lastRunAt: readTime(record.lastRunAt),
      nextRunAt: readTime(record.nextRunAt),
    };
  } catch {
    return {};
  }
}

function writeState(state: StoredAutoUpdateState): void {
  setConfigValue(ConfigKey.picAutoUpdateState, JSON.stringify(state));
}

function isAutoUpdateEnabled(): boolean {
  return getConfigValue(ConfigKey.autoUpdatePicEnabled) === 'true';
}

function isMailNotifyEnabled(): boolean {
  return getConfigValue(ConfigKey.autoUpdateMailNotify) === 'true';
}

function isMessageNotifyEnabled(): boolean {
  return getConfigValue(ConfigKey.autoUpdateMessageNotify) === 'true';
}

function readSelectedProviders(): string[] {
  const raw = getConfigValue(ConfigKey.autoUpdatePicProviders);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return [
      ...new Set(
        parsed.filter(
          (key): key is string => typeof key === 'string' && VALID_PROVIDER_KEYS.has(key),
        ),
      ),
    ];
  } catch {
    return [];
  }
}

function computeNextRunAt(from = new Date()): number {
  const next = new Date(from);
  next.setHours(AUTO_UPDATE_SCHEDULE_HOUR, 0, 0, 0);
  if (next.getTime() <= from.getTime()) {
    next.setDate(next.getDate() + 1);
  }
  return next.getTime();
}

export function getAutoUpdateStatus(): AutoUpdateStatus {
  const enabled = isAutoUpdateEnabled();
  const state = readState();
  return {
    enabled,
    mailNotify: isMailNotifyEnabled(),
    messageNotify: isMessageNotifyEnabled(),
    providers: readSelectedProviders(),
    lastRunAt: state.lastRunAt ?? null,
    nextRunAt: enabled ? (state.nextRunAt ?? computeNextRunAt()) : null,
    running: autoUpdateRunning,
  };
}

function startAutoUpdateRun(options: { providers?: string[] }): AutoUpdateRunResult {
  if (autoUpdateRunning) {
    return {
      ok: false,
      status: 409,
      code: ErrorCode.ResourceConflict,
      message: 'autoUpdateRunning',
    };
  }
  const providers = options.providers ?? readSelectedProviders();
  if (!providers.length) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'noAutoUpdateProviders',
    };
  }

  const startedAt = Date.now();
  const enabled = isAutoUpdateEnabled();
  const previousState = readState();
  const nextRunAt = enabled ? computeNextRunAt(new Date(startedAt)) : null;
  writeState({
    ...previousState,
    lastRunAt: startedAt,
    nextRunAt,
  });
  autoUpdateRunning = true;

  void (async () => {
    let succeeded = false;
    let results: Array<{
      provider: string;
      state: string;
      cachedItems: number;
      error?: string;
    }> = [];
    try {
      try {
        const startedTasks: Array<{ provider: string; taskId: string }> = [];
        for (const providerKey of providers) {
          const result = startProviderCache({
            provider: providerKey,
            limit: AUTO_UPDATE_CACHE_LIMIT,
          });
          if (result.ok && result.taskId) {
            startedTasks.push({ provider: providerKey, taskId: result.taskId });
          } else {
            rootLogger.warn(
              { provider: providerKey, result },
              'auto update provider cache start skipped',
            );
          }
        }
        results = await Promise.all(
          startedTasks.map(async ({ provider, taskId }) => {
            const job = await waitForProviderCacheTask(taskId);
            return {
              provider,
              state: job?.state ?? 'unknown',
              cachedItems: job?.cachedItems ?? 0,
              ...(job?.error ? { error: job.error } : {}),
            };
          }),
        );
        succeeded = results.some((item) => item.state === 'done');
        rootLogger.info(
          { providers: startedTasks.map((item) => item.provider) },
          'auto update run done',
        );
      } catch (error) {
        rootLogger.error({ err: error }, 'auto update run failed');
        if (isMessageNotifyEnabled()) {
          try {
            await sendAutoUpdateFailureMessage(error);
            rootLogger.info({ providers }, 'auto update failure message notification sent');
          } catch (sendError) {
            rootLogger.error({ err: sendError }, 'auto update failure message notification failed');
          }
        }
      }
      const notification = {
        providers,
        since: startedAt,
        results,
      };
      if (succeeded && isMailNotifyEnabled()) {
        try {
          await sendAutoUpdateSuccessMail(notification);
          rootLogger.info({ providers }, 'auto update mail notification sent');
        } catch (error) {
          rootLogger.error({ err: error }, 'auto update mail notification failed');
        }
      }
      if (succeeded && isMessageNotifyEnabled()) {
        try {
          await sendAutoUpdateMessageNotification(notification);
          rootLogger.info({ providers }, 'auto update message notification sent');
        } catch (error) {
          rootLogger.error({ err: error }, 'auto update message notification failed');
        }
      }
    } finally {
      autoUpdateRunning = false;
    }
  })();

  return {
    ok: true,
    data: {
      providers,
      lastRunAt: startedAt,
      nextRunAt,
    },
  };
}

export function runAutoUpdateNow(): AutoUpdateRunResult {
  return startAutoUpdateRun({});
}

export function updateAutoUpdateConfig(input: {
  enabled?: boolean;
  mailNotify?: boolean;
  messageNotify?: boolean;
  providers?: string[];
}): AutoUpdateMutationResult {
  let normalizedProviders: string[] | undefined;
  if (input.providers !== undefined) {
    if (!Array.isArray(input.providers) || input.providers.length > 200) {
      return {
        ok: false,
        status: 400,
        code: ErrorCode.ValidationFailed,
        message: 'invalidRequest',
      };
    }
    const unique = new Set<string>();
    for (const raw of input.providers) {
      if (typeof raw !== 'string') {
        return {
          ok: false,
          status: 400,
          code: ErrorCode.ValidationFailed,
          message: 'invalidRequest',
        };
      }
      const provider = findPicProvider(raw);
      if (!provider) {
        return {
          ok: false,
          status: 400,
          code: ErrorCode.ValidationFailed,
          message: 'invalidProvider',
        };
      }
      unique.add(provider.key);
    }
    normalizedProviders = [...unique];
  }

  const wasEnabled = isAutoUpdateEnabled();
  if (normalizedProviders !== undefined) {
    setConfigValue(ConfigKey.autoUpdatePicProviders, JSON.stringify(normalizedProviders));
  }
  if (input.enabled !== undefined) {
    setConfigValue(ConfigKey.autoUpdatePicEnabled, input.enabled ? 'true' : 'false');
  }
  if (input.mailNotify !== undefined) {
    setConfigValue(ConfigKey.autoUpdateMailNotify, input.mailNotify ? 'true' : 'false');
  }
  if (input.messageNotify !== undefined) {
    setConfigValue(ConfigKey.autoUpdateMessageNotify, input.messageNotify ? 'true' : 'false');
  }
  const enabled = input.enabled ?? wasEnabled;
  const state = readState();

  if (!enabled) {
    writeState({ ...state, nextRunAt: null });
    return { ok: true, status: getAutoUpdateStatus() };
  }

  if (!wasEnabled && enabled) {
    const providers = readSelectedProviders();
    if (providers.length) {
      const runResult = startAutoUpdateRun({ providers });
      if (!runResult.ok) {
        writeState({
          ...state,
          nextRunAt:
            state.nextRunAt && state.nextRunAt > Date.now() ? state.nextRunAt : computeNextRunAt(),
        });
      }
    } else {
      writeState({ ...state, nextRunAt: computeNextRunAt() });
    }
  } else if (!state.nextRunAt || state.nextRunAt <= Date.now()) {
    writeState({ ...state, nextRunAt: computeNextRunAt() });
  }
  return { ok: true, status: getAutoUpdateStatus() };
}

async function tickAutoUpdate(): Promise<void> {
  if (autoUpdateRunning || !isAutoUpdateEnabled()) return;
  const state = readState();
  const now = Date.now();
  const nextRunAt = state.nextRunAt ?? computeNextRunAt();
  if (!state.nextRunAt) {
    writeState({ ...state, nextRunAt });
  }
  if (nextRunAt > now) return;
  const providers = readSelectedProviders();
  if (!providers.length) {
    writeState({ ...state, nextRunAt: computeNextRunAt(new Date(now)) });
    return;
  }
  const result = startAutoUpdateRun({ providers });
  if (!result.ok) {
    rootLogger.warn({ result }, 'auto update scheduled trigger skipped');
  }
}

function scheduleNextTick(): void {
  if (!schedulerStarted) return;
  const state = readState();
  const nextRunAt = state.nextRunAt ?? computeNextRunAt();
  const delay = Math.max(0, Math.min(nextRunAt - Date.now(), AUTO_UPDATE_TICK_MS));
  setTimeout(() => {
    void tickAutoUpdate().finally(scheduleNextTick);
  }, delay);
}

export function startAutoUpdateScheduler(): void {
  if (schedulerStarted) return;
  schedulerStarted = true;
  void tickAutoUpdate().finally(scheduleNextTick);
}
