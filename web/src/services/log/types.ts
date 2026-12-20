export type SystemLogLevel =
  | 'trace'
  | 'debug'
  | 'info'
  | 'warn'
  | 'error'
  | 'fatal';

export interface SystemLogEntry {
  id: string;
  level: SystemLogLevel;
  time: string;
  timeMs: number | null;
  message: string;
  fields: Record<string, unknown>;
  file: string;
  line: number;
}

export interface SystemLogsPage {
  date: string;
  availableDates: string[];
  items: SystemLogEntry[];
  total: number;
  page: number;
  pageSize: number;
  levelCounts: Record<SystemLogLevel, number>;
}

export interface GetSystemLogsParams {
  date?: string;
  level?: SystemLogLevel;
  page?: number;
  pageSize?: number;
  signal?: AbortSignal;
}
