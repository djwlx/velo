import { Progress, Typography } from '@douyinfe/semi-ui';

import type { TaskRecord } from '@/services/task';

import {
  formatDateTime,
  summarizeTaskExtra,
  summarizeTaskResult,
  taskProgressPercent,
} from '../../utils';
import styles from './index.module.scss';

export function TaskDetailPanel({ task }: { task: TaskRecord }) {
  const extraEntries = summarizeTaskExtra(task.extra);
  const resultSummary = summarizeTaskResult(task.result);
  const hasProgress = task.progress.total > 0;

  return (
    <div className={styles.panel}>
      <div className={styles.meta}>
        <Typography.Text type="tertiary" size="small">
          任务 ID：{task.id}
        </Typography.Text>
        <Typography.Text type="tertiary" size="small">
          批次：{task.batchId}
        </Typography.Text>
        {task.scope ? (
          <Typography.Text type="tertiary" size="small">
            范围：{task.scope}
          </Typography.Text>
        ) : null}
        <Typography.Text type="tertiary" size="small">
          创建：{formatDateTime(task.createdAt)}
        </Typography.Text>
      </div>

      <section className={styles.section}>
        <Typography.Text strong size="small">
          进度
        </Typography.Text>
        {hasProgress ? (
          <div className={styles.progressLine}>
            <Progress
              className={styles.progress}
              percent={taskProgressPercent(task)}
              showInfo={false}
              size="small"
              aria-label="任务进度"
            />
            <Typography.Text type="tertiary" size="small">
              {task.progress.current}/{task.progress.total}
            </Typography.Text>
          </div>
        ) : null}
        {task.progress.message ? (
          <Typography.Text type="tertiary" size="small">
            {task.progress.message}
          </Typography.Text>
        ) : !hasProgress ? (
          <Typography.Text type="tertiary" size="small">
            暂无进度信息
          </Typography.Text>
        ) : null}
      </section>

      {extraEntries.length ? (
        <section className={styles.section}>
          <Typography.Text strong size="small">
            扩展字段
          </Typography.Text>
          <div className={styles.extraGrid}>
            {extraEntries.map(([label, value]) => (
              <div key={label} className={styles.extraItem}>
                <Typography.Text type="tertiary" size="small">
                  {label}
                </Typography.Text>
                <Typography.Text size="small">{value}</Typography.Text>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {resultSummary.length ? (
        <section className={styles.section}>
          <Typography.Text strong size="small">
            执行结果
          </Typography.Text>
          <div className={styles.result}>
            {resultSummary.map((item) => (
              <Typography.Text key={item} type="tertiary" size="small">
                {item}
              </Typography.Text>
            ))}
          </div>
        </section>
      ) : null}

      {task.error ? (
        <section className={styles.section}>
          <Typography.Text strong size="small">
            错误信息
          </Typography.Text>
          <Typography.Text type="danger" size="small">
            {task.error}
          </Typography.Text>
        </section>
      ) : null}
    </div>
  );
}
