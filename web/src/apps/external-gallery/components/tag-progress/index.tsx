import { Progress, Tag } from '@douyinfe/semi-ui';

import type { PicTagJob } from '@/services/integration';

import styles from './index.module.scss';

export function TagProgress({ job }: { job: PicTagJob }) {
  const percent =
    job.totalFolders > 0
      ? Math.min(
          100,
          Math.round((job.processedFolders / job.totalFolders) * 100)
        )
      : 0;

  return (
    <section className={styles.tagPanel} aria-live="polite">
      <div className={styles.tagMeta}>
        <Tag
          color={
            job.state === 'running'
              ? 'blue'
              : job.state === 'done'
                ? 'green'
                : 'red'
          }
        >
          {job.state === 'running'
            ? '正在打标签'
            : job.state === 'done'
              ? '打标签已完成'
              : '打标签失败'}
        </Tag>
        <span>
          合集 {job.processedFolders}/{job.totalFolders}
        </span>
        <span>成功 {job.taggedFolders}</span>
        <span>失败 {job.failedFolders}</span>
      </div>
      <Progress
        percent={percent}
        showInfo={false}
        size="small"
        aria-label="打标签进度"
      />
      {job.currentFolder || job.currentStep || job.error ? (
        <div className={styles.tagDetail}>
          {job.currentStep ? <span>步骤：{job.currentStep}</span> : null}
          {job.currentFolder ? <span>合集：{job.currentFolder}</span> : null}
          {job.error ? (
            <span className={styles.tagError}>{job.error}</span>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
