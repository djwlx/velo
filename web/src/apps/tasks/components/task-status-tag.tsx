import { Tag } from '@douyinfe/semi-ui';

import type { TaskStatus } from '@/services/task';

import { TASK_STATUS_META } from '../utils';

export function TaskStatusTag({ status }: { status: TaskStatus }) {
  const meta = TASK_STATUS_META[status] ?? TASK_STATUS_META.pending;
  return <Tag color={meta.color}>{meta.label}</Tag>;
}
