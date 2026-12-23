import { randomUUID } from 'node:crypto';

import { ErrorCode } from '@velo/shared';
import type { Handler } from 'hono';

import type { MessageKey } from '../../i18n/index.js';
import { readJsonRecord } from '../../utils/request.js';
import { fail, success } from '../../utils/response.js';
import { taskEvents } from './events.js';
import { taskExecutor } from './executor.js';
import {
  deleteTaskRows,
  findActiveTaskRow,
  getTaskRow,
  getTaskStatusCounts,
  insertTaskRows,
  listTaskRows,
  listTaskRowsByBatchId,
} from './repository.js';
import type { NewTaskRow, TaskRow } from './schema.js';
import { isTerminalTaskStatus, TASK_STATUS_VALUES, TASK_TYPE_VALUES } from './types.js';
import type {
  CreateTaskBatchInput,
  TaskBatch,
  TaskDto,
  TaskEventListener,
  TaskEventType,
  TaskExtra,
  TaskListPage,
  TaskStats,
  TaskStatus,
  TaskType,
} from './types.js';
import { parseJsonObject, parseJsonResult, serializeJson } from './utils/index.js';

export const DEFAULT_TASK_PAGE_SIZE = 20;
export const MAX_TASK_PAGE_SIZE = 100;

export type TaskListQuery = {
  status?: TaskStatus;
  type?: TaskType;
  page: number;
  pageSize: number;
};

export type ParsedTaskListQuery =
  | { ok: true; value: TaskListQuery }
  | { ok: false; message: MessageKey };

export type TaskListQueryInput = {
  status?: string;
  type?: string;
  page?: string;
  pageSize?: string;
};

export type TaskBatchState = 'running' | 'done' | 'failed';

export type TaskBatchSummary = {
  state: TaskBatchState;
  startedAt: number;
  finishedAt: number | null;
  error: string;
};

function parsePageValue(
  value: string | undefined,
  fallback: number,
  max: number,
): number | undefined {
  const raw = value?.trim();
  if (!raw) return fallback;
  if (!/^\d+$/.test(raw)) return undefined;
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > max) return undefined;
  return parsed;
}

function isValidTaskStatus(value: string): value is TaskStatus {
  return (TASK_STATUS_VALUES as readonly string[]).includes(value);
}

function isValidTaskType(value: string): value is TaskType {
  return (TASK_TYPE_VALUES as readonly string[]).includes(value);
}

export function parseTaskListQuery(input: TaskListQueryInput): ParsedTaskListQuery {
  const rawStatus = input.status?.trim();
  if (rawStatus && !isValidTaskStatus(rawStatus)) {
    return { ok: false, message: 'invalidRequest' };
  }
  const status = rawStatus && isValidTaskStatus(rawStatus) ? rawStatus : undefined;
  const rawType = input.type?.trim();
  if (rawType && !isValidTaskType(rawType)) {
    return { ok: false, message: 'invalidRequest' };
  }
  const type = rawType && isValidTaskType(rawType) ? rawType : undefined;
  const page = parsePageValue(input.page, 1, Number.MAX_SAFE_INTEGER);
  const pageSize = parsePageValue(input.pageSize, DEFAULT_TASK_PAGE_SIZE, MAX_TASK_PAGE_SIZE);
  if (page === undefined || pageSize === undefined) {
    return { ok: false, message: 'invalidPagination' };
  }
  return {
    ok: true,
    value: {
      ...(status ? { status } : {}),
      ...(type ? { type } : {}),
      page,
      pageSize,
    },
  };
}

export function toTaskDto(row: TaskRow): TaskDto {
  return {
    id: row.id,
    type: row.type as TaskType,
    status: row.status as TaskStatus,
    title: row.title,
    batchId: row.batchId,
    scope: row.scope,
    dependsOnId: row.dependsOnId,
    extra: parseJsonObject(row.extra) as TaskExtra,
    result: parseJsonResult(row.result),
    progress: {
      current: row.progressCurrent,
      total: row.progressTotal,
      message: row.progressMessage,
    },
    error: row.error,
    createdAt: row.createdAt.getTime(),
    startedAt: row.startedAt?.getTime() ?? null,
    finishedAt: row.finishedAt?.getTime() ?? null,
    updatedAt: row.updatedAt.getTime(),
  };
}

export function listTasksPage(query: TaskListQuery): TaskListPage {
  const offset = (query.page - 1) * query.pageSize;
  const { rows, total } = listTaskRows({
    ...(query.status ? { status: query.status } : {}),
    ...(query.type ? { type: query.type } : {}),
    newestFirst: true,
    limit: query.pageSize,
    offset,
  });
  return {
    items: rows.map(toTaskDto),
    total,
    page: query.page,
    pageSize: query.pageSize,
  };
}

export function getTaskStats(): TaskStats {
  const counts = getTaskStatusCounts();
  return {
    ...counts,
    total: Object.values(counts).reduce((sum, value) => sum + value, 0),
  };
}

export function deleteTasks(ids: string[]): number {
  const deleted = deleteTaskRows(ids);
  if (deleted > 0) taskEvents.emit('tasksDeleted', { taskIds: ids });
  return deleted;
}

export function createTaskBatch(input: CreateTaskBatchInput): TaskBatch {
  if (!input.tasks.length) {
    throw new Error('Task batch requires at least one task');
  }

  const now = new Date();
  const batchId = randomUUID();
  const scope = input.scope ?? '';
  const taskIds = new Map<string, string>();
  for (const task of input.tasks) {
    if (!task.key) continue;
    if (taskIds.has(task.key)) {
      throw new Error(`Duplicate task key: ${task.key}`);
    }
    taskIds.set(task.key, randomUUID());
  }

  const rows: NewTaskRow[] = input.tasks.map((task, index) => {
    const id = task.key ? (taskIds.get(task.key) as string) : randomUUID();
    const dependsOnId = task.dependsOnKey ? taskIds.get(task.dependsOnKey) : undefined;
    if (task.dependsOnKey && !dependsOnId) {
      throw new Error(`Unknown dependency task key: ${task.dependsOnKey}`);
    }
    return {
      id,
      type: task.type,
      status: 'pending',
      title: task.title,
      batchId,
      scope: task.scope ?? scope,
      dependsOnId: dependsOnId ?? null,
      extra: serializeJson(task.extra),
      result: null,
      progressCurrent: 0,
      progressTotal: 0,
      progressMessage: '',
      error: '',
      createdAt: new Date(now.getTime() + index),
      updatedAt: now,
    };
  });

  insertTaskRows(rows);
  taskEvents.emit('tasksCreated', { taskIds: rows.map((row) => row.id as string) });
  taskExecutor.wake();
  return {
    batchId,
    tasks: listTaskRowsByBatchId(batchId).map(toTaskDto),
  };
}

export function hasActiveTask(types: TaskType | readonly TaskType[], scope?: string): boolean {
  const typeList = typeof types === 'string' ? [types] : types;
  return Boolean(findActiveTaskRow(typeList, scope));
}

export function getTaskById(id: string): TaskDto | null {
  const row = getTaskRow(id);
  return row ? toTaskDto(row) : null;
}

export function onTaskEvent<K extends TaskEventType>(
  type: K,
  listener: TaskEventListener<K>,
): () => void {
  return taskEvents.on(type, listener);
}

export function waitForTask(taskId: string): Promise<TaskDto | null> {
  const initial = getTaskRow(taskId);
  if (!initial) return Promise.resolve(null);
  if (isTerminalTaskStatus(initial.status as TaskStatus)) {
    return Promise.resolve(toTaskDto(initial));
  }
  return new Promise((resolve) => {
    const cleanup = () => {
      unsubscribeFinished();
      unsubscribeDeleted();
    };
    const unsubscribeFinished = taskEvents.on('taskFinished', (event) => {
      if (event.taskId !== taskId) return;
      cleanup();
      const row = getTaskRow(taskId);
      resolve(row ? toTaskDto(row) : null);
    });
    const unsubscribeDeleted = taskEvents.on('tasksDeleted', (event) => {
      if (!event.taskIds.includes(taskId)) return;
      cleanup();
      resolve(null);
    });
  });
}

export function resolveTaskBatchState(tasks: Array<Pick<TaskDto, 'status'>>): TaskBatchState {
  if (tasks.some((task) => task.status === 'pending' || task.status === 'running')) {
    return 'running';
  }
  if (tasks.some((task) => task.status === 'failed' || task.status === 'cancelled')) {
    return 'failed';
  }
  return 'done';
}

export function summarizeTaskBatch(tasks: TaskDto[]): TaskBatchSummary {
  if (!tasks.length) {
    return { state: 'done', startedAt: 0, finishedAt: null, error: '' };
  }
  const terminal = tasks.every((task) => isTerminalTaskStatus(task.status));
  const failed = tasks.find((task) => task.status === 'failed' || task.status === 'cancelled');
  return {
    state: resolveTaskBatchState(tasks),
    startedAt: Math.min(...tasks.map((task) => task.startedAt ?? task.createdAt)),
    finishedAt: terminal
      ? Math.max(...tasks.map((task) => task.finishedAt ?? task.updatedAt))
      : null,
    error: failed?.error ?? '',
  };
}

export const listTasksHandler: Handler = (c) => {
  c.header('Cache-Control', 'no-store');
  const parsed = parseTaskListQuery({
    status: c.req.query('status'),
    type: c.req.query('type'),
    page: c.req.query('page'),
    pageSize: c.req.query('pageSize'),
  });
  if (!parsed.ok) {
    return c.json(fail(parsed.message, ErrorCode.ValidationFailed), 400);
  }
  return c.json(success(listTasksPage(parsed.value)));
};

export const getTaskStatsHandler: Handler = (c) => {
  c.header('Cache-Control', 'no-store');
  return c.json(success(getTaskStats()));
};

export const getTaskHandler: Handler = (c) => {
  c.header('Cache-Control', 'no-store');
  const id = c.req.param('id')?.trim() ?? '';
  if (!id || id.length > 100) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const task = getTaskById(id);
  if (!task) {
    return c.json(fail('taskNotFound', ErrorCode.ResourceNotFound), 404);
  }
  return c.json(success(task));
};

export const deleteTasksHandler: Handler = async (c) => {
  c.header('Cache-Control', 'no-store');
  const record = await readJsonRecord(c.req);
  if (!record) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const rawIds = record.ids;
  if (!Array.isArray(rawIds) || !rawIds.length || rawIds.length > 500) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const ids = new Set<string>();
  for (const item of rawIds) {
    if (typeof item !== 'string') {
      return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
    }
    const id = item.trim();
    if (!id || id.length > 100) {
      return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
    }
    ids.add(id);
  }
  return c.json(success({ deleted: deleteTasks([...ids]) }));
};
