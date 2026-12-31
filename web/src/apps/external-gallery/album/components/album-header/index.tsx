import { IconArrowLeft, IconDownload, IconRefresh } from '@douyinfe/semi-icons';
import { Button, Space, Tag } from '@douyinfe/semi-ui';

import type { ExternalGalleryFolder } from '@/services/integration';

import { buildFolderDisplayTags, getAiTagColor } from '../../../utils';
import styles from './index.module.scss';

export function AlbumHeader({
  folder,
  seriesId,
  total,
  startingDownload,
  startingTag,
  trashing,
  loading,
  loadingMore,
  onBack,
  onDownload,
  onTag,
  onTrash,
  onRefresh,
}: {
  folder: ExternalGalleryFolder | null;
  seriesId: string;
  total: number;
  startingDownload: boolean;
  startingTag: boolean;
  trashing: boolean;
  loading: boolean;
  loadingMore: boolean;
  onBack: () => void;
  onDownload: () => void;
  onTag: () => void;
  onTrash: () => void;
  onRefresh: () => void;
}) {
  const folderTags = folder ? buildFolderDisplayTags(folder) : [];

  return (
    <header className={styles.header}>
      <div className={styles.heading}>
        <Button icon={<IconArrowLeft />} theme="borderless" onClick={onBack}>
          返回图库
        </Button>
        <div className={styles.titleBlock}>
          <h1>{folder?.title || seriesId || '图库相册'}</h1>
          {folder ? (
            <>
              <div className={styles.meta}>
                <Tag color="blue">{folder.providerName}</Tag>
                <span>{folder.date}</span>
                <span>{total} 张图片</span>
              </div>
              {folderTags.length ? (
                <div className={styles.tags}>
                  {folderTags.map(({ name, isAi }) => (
                    <Tag
                      key={`${isAi ? 'ai' : 'tag'}-${name}`}
                      size="small"
                      color={isAi ? getAiTagColor(name) : 'white'}
                    >
                      {name}
                    </Tag>
                  ))}
                </div>
              ) : null}
            </>
          ) : null}
        </div>
      </div>
      <Space wrap>
        <Button
          icon={<IconDownload />}
          loading={startingDownload}
          disabled={!folder}
          onClick={onDownload}
        >
          缓存到本地
        </Button>
        <Button
          theme="outline"
          type="primary"
          loading={startingTag}
          disabled={!folder}
          onClick={onTag}
        >
          打标签
        </Button>
        <Button
          type="danger"
          loading={trashing}
          disabled={!folder}
          onClick={onTrash}
        >
          放入废纸篓
        </Button>
        <Button
          icon={<IconRefresh spin={loading} />}
          disabled={loading || loadingMore}
          onClick={onRefresh}
        >
          刷新
        </Button>
      </Space>
    </header>
  );
}
