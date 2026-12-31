import { useEffect, useState } from 'react';
import { IconImage, IconUpload } from '@douyinfe/semi-icons';
import { Button, Upload } from '@douyinfe/semi-ui';

import { toast } from '@/lib/toast';
import {
  getMangaLocalCoverUrl,
  updateMangaLibraryCover,
} from '@/services/manga';
import type { MangaLibrarySeriesDetail } from '@/services/manga';

import styles from './index.module.scss';

export function LocalSeriesCover({
  localSeriesId,
  coverPath,
  disabled = false,
  onUpdated,
}: {
  localSeriesId: string;
  coverPath?: string;
  disabled?: boolean;
  onUpdated: (detail: MangaLibrarySeriesDetail) => void;
}) {
  const [version, setVersion] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [coverPath]);
  const localUrl = coverPath
    ? `${getMangaLocalCoverUrl(localSeriesId)}&v=${version}`
    : undefined;
  const src = failed ? undefined : localUrl;

  return (
    <div className={styles.coverColumn}>
      <div className={styles.cover}>
        {src && !failed ? (
          <img
            key={src}
            src={src}
            alt="漫画封面"
            className={styles.coverImage}
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
          />
        ) : (
          <div className={styles.coverFallback} aria-hidden="true">
            <IconImage />
          </div>
        )}
      </div>
      <Upload
        action="/api/manga/library/series/cover"
        accept="image/*"
        showUploadList={false}
        disabled={disabled || uploading}
        customRequest={({ fileInstance, onSuccess, onError }) => {
          setUploading(true);
          void updateMangaLibraryCover(localSeriesId, fileInstance)
            .then((response) => {
              setFailed(false);
              setVersion((value) => value + 1);
              toast.add({
                type: 'success',
                title: '封面已更新并写入 cover.jpg',
              });
              onUpdated(response.data);
              onSuccess(response.data);
            })
            .catch(() => {
              onError({ status: 400 });
            })
            .finally(() => {
              setUploading(false);
            });
        }}
      >
        <Button
          icon={<IconUpload />}
          loading={uploading}
          disabled={disabled}
          block
        >
          更换封面
        </Button>
      </Upload>
    </div>
  );
}
