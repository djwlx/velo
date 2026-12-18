import { Progress, Tag } from '@douyinfe/semi-ui';

import type { ExternalLocalDownloadJob } from '@/services/integration';

import styles from './index.module.scss';

export function DownloadProgress({ job }: { job: ExternalLocalDownloadJob }) {
  const percent =
    job.totalFiles > 0
      ? Math.min(100, Math.round((job.processedFiles / job.totalFiles) * 100))
      : 0;

  return (
    <section className={styles.downloadPanel} aria-live="polite">
      <div className={styles.downloadMeta}>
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
            ? '正在缓存到本地'
            : job.state === 'done'
              ? '本地缓存已完成'
              : '本地缓存失败'}
        </Tag>
        <span>
          合集 {job.processedFolders}/{job.totalFolders}
        </span>
        <span>
          图片 {job.processedFiles}/{job.totalFiles}
        </span>
        <span>成功 {job.downloadedFiles}</span>
        <span>跳过 {job.skippedFiles}</span>
        <span>失败 {job.failedFiles}</span>
      </div>
      <Progress
        percent={percent}
        showInfo={false}
        size="small"
        aria-label="本地缓存进度"
      />
      {job.currentFolder || job.currentFile || job.error ? (
        <div className={styles.downloadDetail}>
          {job.currentFolder ? <span>合集：{job.currentFolder}</span> : null}
          {job.currentFile ? <span>当前：{job.currentFile}</span> : null}
          {job.error ? (
            <span className={styles.downloadError}>{job.error}</span>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
