import {
  IconAlertTriangle,
  IconFile,
  IconFolder,
  IconFolderOpen,
  IconLoading,
  IconRefresh,
  IconSave,
  IconTickCircle,
} from '@douyinfe/semi-icons';
import { Button, Space, Tag, Typography } from '@douyinfe/semi-ui';

import type { MangaLibraryStructure } from '@/services/manga';

import styles from './index.module.scss';

function formatFileSize(size?: number) {
  if (!size) return '';
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(0)} KB`;
  return `${(size / 1024 / 1024).toFixed(1)} MB`;
}

function directoryName(directory?: string) {
  if (!directory) return '';
  const parts = directory.split('/').filter(Boolean);
  return parts.at(-1) ?? directory;
}

export function LocalSeriesStructure({
  structure,
  loading,
  generating,
  disabled = false,
  onRefresh,
  onGenerate,
}: {
  structure: MangaLibraryStructure | null;
  loading: boolean;
  generating: boolean;
  disabled?: boolean;
  onRefresh: () => void;
  onGenerate: () => void;
}) {
  const chapters = structure?.chapters ?? [];
  const chapterById = new Map(chapters.map((chapter) => [chapter.id, chapter]));
  const comicInfoCount = chapters.filter(
    (chapter) => chapter.exists && chapter.hasComicInfo
  ).length;
  const missingChapters = chapters.filter((chapter) => !chapter.exists);
  const seriesJsonLabel = structure?.seriesJson.valid
    ? 'series.json 有效'
    : structure?.seriesJson.exists
      ? 'series.json 无效'
      : 'series.json 缺失';
  const seriesJsonColor = structure?.seriesJson.valid
    ? 'green'
    : structure?.seriesJson.exists
      ? 'red'
      : 'orange';

  return (
    <section className={styles.panel}>
      <div className={styles.header}>
        <div className={styles.heading}>
          <Typography.Text strong>目录结构</Typography.Text>
          <Typography.Text type="tertiary" size="small">
            检查本地目录是否符合 Komga 库结构（series.json、cover.jpg、章节
            ComicInfo.xml）
          </Typography.Text>
        </div>
        <Space wrap>
          <Button
            icon={<IconRefresh />}
            loading={loading}
            disabled={generating}
            onClick={onRefresh}
          >
            刷新
          </Button>
          <Button
            theme="solid"
            type="primary"
            icon={<IconSave />}
            loading={generating}
            disabled={disabled || !structure?.directoryExists}
            onClick={onGenerate}
          >
            生成 Komga 数据
          </Button>
        </Space>
      </div>

      {loading && !structure ? (
        <div className={styles.statusState}>
          <IconLoading spin />
          <span>正在读取目录结构…</span>
        </div>
      ) : null}

      {structure ? (
        <>
          <div className={styles.pathRow}>
            <IconFolderOpen />
            <Typography.Text
              code
              ellipsis={{ showTooltip: true }}
              className={styles.path}
            >
              {structure.directory ?? '未找到本地目录'}
            </Typography.Text>
            {structure.komgaReady ? (
              <Tag color="green" prefixIcon={<IconTickCircle />}>
                Komga 就绪
              </Tag>
            ) : (
              <Tag color="orange">需要生成数据</Tag>
            )}
          </div>

          <div className={styles.checks}>
            <Tag color={structure.directoryExists ? 'green' : 'red'}>
              {structure.directoryExists ? '目录存在' : '目录不存在'}
            </Tag>
            <Tag color={seriesJsonColor}>{seriesJsonLabel}</Tag>
            <Tag color={structure.cover.exists ? 'green' : 'orange'}>
              封面 {structure.cover.fileName ?? 'cover.jpg'}
              {structure.cover.exists ? ' 存在' : ' 缺失'}
            </Tag>
            <Tag
              color={
                chapters.length > 0 && comicInfoCount === chapters.length
                  ? 'green'
                  : 'orange'
              }
            >
              ComicInfo {comicInfoCount}/{chapters.length}
            </Tag>
            {missingChapters.length > 0 ? (
              <Tag color="red">{missingChapters.length} 话文件缺失</Tag>
            ) : null}
          </div>

          {structure.directoryExists ? (
            <div className={styles.tree}>
              <div className={styles.treeRoot}>
                <IconFolder />
                <span>{directoryName(structure.directory) || '系列目录'}</span>
              </div>
              {structure.entries.map((entry) => {
                const chapter =
                  entry.chapterId !== undefined
                    ? chapterById.get(entry.chapterId)
                    : undefined;
                return (
                  <div key={entry.name} className={styles.treeRow}>
                    {entry.kind === 'directory' ? <IconFolder /> : <IconFile />}
                    <span className={styles.entryName}>{entry.name}</span>
                    {entry.size ? (
                      <span className={styles.entrySize}>
                        {formatFileSize(entry.size)}
                      </span>
                    ) : null}
                    {entry.role === 'seriesJson' ? (
                      <Tag size="small" color={seriesJsonColor}>
                        {structure.seriesJson.valid ? '有效' : '无效'}
                      </Tag>
                    ) : null}
                    {entry.role === 'cover' ? (
                      <Tag size="small" color="green">
                        封面
                      </Tag>
                    ) : null}
                    {entry.role === 'chapter' && chapter ? (
                      <Tag
                        size="small"
                        color={chapter.hasComicInfo ? 'green' : 'orange'}
                      >
                        {chapter.hasComicInfo
                          ? '含 ComicInfo.xml'
                          : '缺少 ComicInfo.xml'}
                      </Tag>
                    ) : null}
                    {entry.role === 'other' ? (
                      <Tag size="small" color="grey">
                        未索引
                      </Tag>
                    ) : null}
                  </div>
                );
              })}
              {missingChapters.map((chapter) => (
                <div key={`missing-${chapter.id}`} className={styles.treeRow}>
                  <IconAlertTriangle className={styles.warningIcon} />
                  <span className={styles.entryName}>{chapter.localPath}</span>
                  <Tag size="small" color="red">
                    章节文件缺失
                  </Tag>
                </div>
              ))}
            </div>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
