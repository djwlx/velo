import { rootLogger } from '../../libs/logger.js';
import { taskEvents } from './events.js';
import {
  getTaskRow,
  listRunnableTaskRows,
  listRunningTaskRows,
  updateTaskRow,
} from './repository.js';
import type { TaskUpdate } from './repository.js';
import type { TaskRow } from './schema.js';
import type { TaskHandler, TaskProgressPatch, TaskType } from './types.js';
import { parseJsonObject } from './utils/index.js';

const MAX_CONCURRENT_TASKS = 3;
const PROGRESS_FLUSH_INTERVAL_MS = 1000;

export class TaskExecutor {
  private static instance: TaskExecutor | null = null;

  static getInstance(): TaskExecutor {
    TaskExecutor.instance ??= new TaskExecutor();
    return TaskExecutor.instance;
  }

  private readonly handlers = new Map<TaskType, TaskHandler>();
  private readonly runningTaskIds = new Set<string>();
  private readonly pendingProgress = new Map<string, TaskProgressPatch>();
  private readonly progressFlushTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly lastProgressFlushAt = new Map<string, number>();
  private started = false;
  private wakeScheduled = false;

  private constructor() {}

  register(type: TaskType, handler: TaskHandler): void {
    if (this.handlers.has(type)) {
      throw new Error(`Task handler already registered: ${type}`);
    }
    this.handlers.set(type, handler);
  }

  start(): void {
    if (this.started) return;
    this.started = true;
    this.recoverInterruptedTasks();
    this.wake();
  }

  wake(): void {
    if (!this.started || this.wakeScheduled) return;
    this.wakeScheduled = true;
    setTimeout(() => {
      this.wakeScheduled = false;
      void this.tick();
    }, 0);
  }

  private recoverInterruptedTasks(): void {
    for (const row of listRunningTaskRows()) {
      updateTaskRow(row.id, {
        status: 'failed',
        error: '服务重启，任务已中断',
        finishedAt: new Date(),
      });
    }
  }

  private failTask(row: TaskRow, message: string): void {
    updateTaskRow(row.id, {
      status: 'failed',
      error: message,
      finishedAt: new Date(),
      progressMessage: '',
    });
    taskEvents.emit('taskFinished', { taskId: row.id, status: 'failed' });
  }

  private selectRunnableTask(): TaskRow | undefined {
    while (true) {
      const rows = listRunnableTaskRows();
      let changed = false;

      for (const row of rows) {
        if (row.dependsOnId) {
          const dependency = getTaskRow(row.dependsOnId);
          if (!dependency || dependency.status === 'failed' || dependency.status === 'cancelled') {
            this.failTask(row, '依赖任务失败或不存在');
            changed = true;
            break;
          }
          if (dependency.status !== 'done') continue;
        }

        if (!this.handlers.has(row.type as TaskType)) {
          this.failTask(row, '未注册任务处理器');
          changed = true;
          break;
        }

        return row;
      }

      if (!changed) return undefined;
    }
  }

  private updateProgress(taskId: string, patch: TaskProgressPatch): void {
    if (!this.runningTaskIds.has(taskId)) return;
    const update: TaskProgressPatch = { ...this.pendingProgress.get(taskId) };
    if (patch.current !== undefined) {
      update.current = Math.max(0, Math.floor(patch.current));
    }
    if (patch.total !== undefined) {
      update.total = Math.max(0, Math.floor(patch.total));
    }
    if (patch.message !== undefined) {
      update.message = patch.message;
    }
    if (Object.keys(update).length === 0) return;
    this.pendingProgress.set(taskId, update);

    if (this.progressFlushTimers.has(taskId)) return;
    const lastFlushAt = this.lastProgressFlushAt.get(taskId);
    const elapsed = lastFlushAt === undefined ? PROGRESS_FLUSH_INTERVAL_MS : Date.now() - lastFlushAt;
    const delay = Math.max(0, PROGRESS_FLUSH_INTERVAL_MS - elapsed);
    if (delay === 0) {
      this.flushProgress(taskId);
      return;
    }
    const timer = setTimeout(() => {
      this.progressFlushTimers.delete(taskId);
      this.flushProgress(taskId);
    }, delay);
    this.progressFlushTimers.set(taskId, timer);
  }

  private flushProgress(taskId: string): void {
    const timer = this.progressFlushTimers.get(taskId);
    if (timer) {
      clearTimeout(timer);
      this.progressFlushTimers.delete(taskId);
    }
    const patch = this.pendingProgress.get(taskId);
    if (!patch) return;
    this.pendingProgress.delete(taskId);

    const update: TaskUpdate = {};
    if (patch.current !== undefined) update.progressCurrent = patch.current;
    if (patch.total !== undefined) update.progressTotal = patch.total;
    if (patch.message !== undefined) update.progressMessage = patch.message;
    if (Object.keys(update).length === 0) return;
    updateTaskRow(taskId, update);
    this.lastProgressFlushAt.set(taskId, Date.now());
    taskEvents.emit('taskProgress', { taskId });
  }

  private clearProgressState(taskId: string): void {
    const timer = this.progressFlushTimers.get(taskId);
    if (timer) {
      clearTimeout(timer);
      this.progressFlushTimers.delete(taskId);
    }
    this.pendingProgress.delete(taskId);
    this.lastProgressFlushAt.delete(taskId);
  }

  private async executeTask(row: TaskRow, handler: TaskHandler): Promise<void> {
    try {
      const result = await handler({
        task: {
          id: row.id,
          type: row.type as TaskType,
          batchId: row.batchId,
          scope: row.scope,
          dependsOnId: row.dependsOnId,
          extra: parseJsonObject(row.extra),
        },
        updateProgress: (patch) => this.updateProgress(row.id, patch),
      });

      this.flushProgress(row.id);
      const current = getTaskRow(row.id);
      if (!current || current.status !== 'running') return;
      updateTaskRow(row.id, {
        status: 'done',
        finishedAt: new Date(),
        ...(result ? { result: JSON.stringify(result) } : {}),
        progressMessage: '',
        ...(current.progressTotal > 0 ? { progressCurrent: current.progressTotal } : {}),
      });
      taskEvents.emit('taskFinished', { taskId: row.id, status: 'done' });
      rootLogger.info({ taskId: row.id, type: row.type, title: row.title }, 'background task done');
    } catch (error) {
      this.flushProgress(row.id);
      const message = (error instanceof Error ? error.message : String(error)).slice(0, 1000);
      updateTaskRow(row.id, {
        status: 'failed',
        error: message,
        finishedAt: new Date(),
        progressMessage: '',
      });
      taskEvents.emit('taskFinished', { taskId: row.id, status: 'failed' });
      rootLogger.error(
        { err: error, taskId: row.id, type: row.type, title: row.title },
        'background task failed',
      );
    } finally {
      this.clearProgressState(row.id);
      this.runningTaskIds.delete(row.id);
      this.wake();
    }
  }

  private launchTask(row: TaskRow): void {
    const handler = this.handlers.get(row.type as TaskType);
    if (!handler) return;

    this.runningTaskIds.add(row.id);
    updateTaskRow(row.id, {
      status: 'running',
      startedAt: new Date(),
      finishedAt: null,
      error: '',
      progressMessage: '',
    });
    taskEvents.emit('taskStarted', { taskId: row.id });
    const runningRow = getTaskRow(row.id) ?? row;
    void this.executeTask(runningRow, handler);
  }

  private async tick(): Promise<void> {
    if (!this.started) return;
    while (this.runningTaskIds.size < MAX_CONCURRENT_TASKS) {
      const row = this.selectRunnableTask();
      if (!row) break;
      this.launchTask(row);
    }
  }
}

export const taskExecutor = TaskExecutor.getInstance();
