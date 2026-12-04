import type { ReactNode } from 'react';
import type { ProTableColumn, ProTableProps } from '../pro-table';
import type { FileTableBreadcrumbItem } from './components/TableHeader';

export interface FileListTableLoadParams {
  cid: string;
  page: number;
  pageSize: number;
}

export interface FileListTableLoadResult<T> {
  items: T[];
  page: number;
  total: number;
  path?: FileTableBreadcrumbItem[];
}

export interface FileListTableActionControls {
  /** 重新加载当前目录并清空选择 */
  refresh: () => void;
}

export interface FileListTableSelection<T> {
  getKey: (item: T) => string;
  renderActions: (
    selectedItems: readonly T[],
    controls: FileListTableActionControls
  ) => ReactNode;
}

export interface FileListTableProps<T> extends Pick<
  ProTableProps<T>,
  'className' | 'columns' | 'rowKey' | 'onRowClick'
> {
  cid: string;
  onNavigate?: (entry: FileTableBreadcrumbItem, index: number) => void;
  loadPage: (
    params: FileListTableLoadParams
  ) => Promise<FileListTableLoadResult<T>>;
  pageSize?: number;
  emptyText?: ReactNode;
  selection?: FileListTableSelection<T>;
}

export interface FileListTableColumn<T> extends ProTableColumn<T> {}
