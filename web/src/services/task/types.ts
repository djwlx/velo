export type TaskStatus =
  | 'pending'
  | 'running'
  | 'done'
  | 'failed'
  | 'cancelled';

export type TaskType =
  | 'pic.cache.fetchDay'
  | 'pic.cache.saveDay'
  | 'pic.tag.folder'
  | 'pic.download.folder'
  | 'pan115.cache';

export interface TaskProgress {
  current: number;
  total: number;
  message: string;
}

export interface TaskRecord {
  id: string;
  type: TaskType | string;
  status: TaskStatus;
  title: string;
  batchId: string;
  scope: string;
  dependsOnId: string | null;
  extra: Record<string, unknown>;
  result: Record<string, unknown> | null;
  progress: TaskProgress;
  error: string;
  createdAt: number;
  startedAt: number | null;
  finishedAt: number | null;
  updatedAt: number;
}

export interface TaskListPage {
  items: TaskRecord[];
  total: number;
  page: number;
  pageSize: number;
}

export interface TaskStats {
  total: number;
  pending: number;
  running: number;
  done: number;
  failed: number;
  cancelled: number;
}

export interface TaskListParams {
  status?: TaskStatus;
  type?: TaskType | string;
  page?: number;
  pageSize?: number;
  signal?: AbortSignal;
}
