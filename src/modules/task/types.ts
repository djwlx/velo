export const TASK_STATUS = {
  pending: 'pending',
  running: 'running',
  done: 'done',
  failed: 'failed',
  cancelled: 'cancelled',
} as const;

export type TaskStatus = (typeof TASK_STATUS)[keyof typeof TASK_STATUS];

export const TASK_STATUS_VALUES = Object.values(TASK_STATUS) as readonly TaskStatus[];

export function isTerminalTaskStatus(status: TaskStatus): boolean {
  return status === 'done' || status === 'failed' || status === 'cancelled';
}

export const TASK_TYPE = {
  picProviderCache: 'pic.provider.cache',
  picTagFolder: 'pic.tag.folder',
  picDownloadFolder: 'pic.download.folder',
  picCloudflareUpload: 'pic.cloudflare.upload',
  mangaDownloadSeries: 'manga.download.series',
  pan115Cache: 'pan115.cache',
} as const;

export type TaskType = (typeof TASK_TYPE)[keyof typeof TASK_TYPE];

export const TASK_TYPE_VALUES = Object.values(TASK_TYPE) as readonly TaskType[];

export type TaskExtra = Record<string, unknown>;
export type TaskResult = Record<string, unknown>;

export type PicProviderCacheExtra = {
  provider: string;
  limit: number;
};

export type PicTagFolderExtra = {
  provider: string;
  seriesId: string;
  rowId?: number;
  title: string;
  startDate?: string;
  endDate?: string;
};

export type PicDownloadFolderExtra = {
  provider: string;
  seriesId: string;
  title: string;
  totalFiles: number;
};

export type PicCloudflareUploadExtra = {
  fileId: number;
  title: string;
};

export type MangaDownloadSeriesExtra = {
  localSeriesId?: string;
  provider?: string;
  seriesId?: string;
  quality: string;
  title: string;
};

export type Pan115CacheExtra = {
  fileClass: string;
  cid: string;
  name: string;
  delayMs: number;
};

export type TaskProgress = {
  current: number;
  total: number;
  message: string;
};

export type TaskProgressPatch = Partial<TaskProgress>;

export type TaskDto = {
  id: string;
  type: TaskType;
  status: TaskStatus;
  title: string;
  batchId: string;
  scope: string;
  dependsOnId: string | null;
  extra: TaskExtra;
  result: TaskResult | null;
  progress: TaskProgress;
  error: string;
  createdAt: number;
  startedAt: number | null;
  finishedAt: number | null;
  updatedAt: number;
};

export type TaskEventMap = {
  tasksCreated: { taskIds: string[] };
  taskStarted: { taskId: string };
  taskProgress: { taskId: string };
  taskFinished: { taskId: string; status: TaskStatus };
  tasksDeleted: { taskIds: string[] };
};

export type TaskEventType = keyof TaskEventMap;

export type TaskEventListener<K extends TaskEventType = TaskEventType> = (
  payload: TaskEventMap[K],
) => void;

export type TaskListPage = {
  items: TaskDto[];
  total: number;
  page: number;
  pageSize: number;
};

export type TaskStats = {
  total: number;
  pending: number;
  running: number;
  done: number;
  failed: number;
  cancelled: number;
};

export type TaskBatchItemInput = {
  key?: string;
  type: TaskType;
  title: string;
  scope?: string;
  extra?: TaskExtra;
  dependsOnKey?: string;
};

export type CreateTaskBatchInput = {
  scope?: string;
  tasks: TaskBatchItemInput[];
};

export type TaskBatch = {
  batchId: string;
  tasks: TaskDto[];
};

export type TaskExecutionContext = {
  task: {
    id: string;
    type: TaskType;
    batchId: string;
    scope: string;
    dependsOnId: string | null;
    extra: TaskExtra;
  };
  updateProgress: (patch: TaskProgressPatch) => void;
};

export type TaskHandler = (context: TaskExecutionContext) => Promise<TaskResult | void>;
