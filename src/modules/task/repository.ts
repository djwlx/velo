import { and, asc, count, desc, eq, inArray } from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';

import { db, getRunChanges } from '../../libs/db/index.js';
import { tasks } from './schema.js';
import type { NewTaskRow, TaskRow } from './schema.js';
import type { TaskStatus, TaskType } from './types.js';

export type TaskUpdate = Partial<
  Pick<
    TaskRow,
    | 'status'
    | 'title'
    | 'extra'
    | 'result'
    | 'progressCurrent'
    | 'progressTotal'
    | 'progressMessage'
    | 'error'
    | 'startedAt'
    | 'finishedAt'
  >
>;

export type TaskListFilter = {
  status?: TaskStatus;
  type?: TaskType;
  newestFirst?: boolean;
  limit: number;
  offset: number;
};

export function insertTaskRows(rows: NewTaskRow[]): void {
  if (!rows.length) return;
  db.transaction((tx) => {
    for (const row of rows) {
      tx.insert(tasks).values(row).run();
    }
  });
}

export function getTaskRow(id: string): TaskRow | undefined {
  return db.select().from(tasks).where(eq(tasks.id, id)).get();
}

export function updateTaskRow(id: string, patch: TaskUpdate): void {
  db.update(tasks)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(tasks.id, id))
    .run();
}

function listConditions(filter: TaskListFilter): SQL[] {
  const conditions: SQL[] = [];
  if (filter.status) conditions.push(eq(tasks.status, filter.status));
  if (filter.type) conditions.push(eq(tasks.type, filter.type));
  return conditions;
}

export function listTaskRows(filter: TaskListFilter): { rows: TaskRow[]; total: number } {
  const conditions = listConditions(filter);
  const where = conditions.length ? and(...conditions) : undefined;
  const order = filter.newestFirst
    ? [desc(tasks.createdAt), desc(tasks.id)]
    : [asc(tasks.createdAt), asc(tasks.id)];
  const rows = db
    .select()
    .from(tasks)
    .where(where)
    .orderBy(...order)
    .limit(filter.limit)
    .offset(filter.offset)
    .all();
  const total = db.select({ value: count() }).from(tasks).where(where).get()?.value ?? 0;
  return { rows, total };
}

export function listTaskRowsByBatchId(batchId: string): TaskRow[] {
  return db
    .select()
    .from(tasks)
    .where(eq(tasks.batchId, batchId))
    .orderBy(asc(tasks.createdAt), asc(tasks.id))
    .all();
}

export function listRunnableTaskRows(): TaskRow[] {
  return db
    .select()
    .from(tasks)
    .where(eq(tasks.status, 'pending'))
    .orderBy(asc(tasks.createdAt), asc(tasks.id))
    .all();
}

export function findLatestTaskRow(
  types: readonly TaskType[],
  scope?: string,
): TaskRow | undefined {
  const conditions: SQL[] = [inArray(tasks.type, [...types])];
  if (scope !== undefined) conditions.push(eq(tasks.scope, scope));
  return db
    .select()
    .from(tasks)
    .where(and(...conditions))
    .orderBy(desc(tasks.createdAt), desc(tasks.id))
    .limit(1)
    .get();
}

export function findActiveTaskRow(
  types: readonly TaskType[],
  scope?: string,
): TaskRow | undefined {
  const conditions: SQL[] = [
    inArray(tasks.type, [...types]),
    inArray(tasks.status, ['pending', 'running']),
  ];
  if (scope !== undefined) conditions.push(eq(tasks.scope, scope));
  return db
    .select()
    .from(tasks)
    .where(and(...conditions))
    .orderBy(asc(tasks.createdAt), asc(tasks.id))
    .limit(1)
    .get();
}

export function listRunningTaskRows(): TaskRow[] {
  return db.select().from(tasks).where(eq(tasks.status, 'running')).all();
}

export function deleteTaskRows(ids: string[]): number {
  if (!ids.length) return 0;
  return getRunChanges(db.delete(tasks).where(inArray(tasks.id, ids)).run());
}

export function getTaskStatusCounts(): Record<TaskStatus, number> {
  const rows = db
    .select({ status: tasks.status, value: count() })
    .from(tasks)
    .groupBy(tasks.status)
    .all();
  const counts: Record<TaskStatus, number> = {
    pending: 0,
    running: 0,
    done: 0,
    failed: 0,
    cancelled: 0,
  };
  for (const row of rows) {
    if (row.status in counts) counts[row.status as TaskStatus] = row.value;
  }
  return counts;
}
