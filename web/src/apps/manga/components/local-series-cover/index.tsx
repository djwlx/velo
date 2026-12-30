import { useState } from 'react';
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
  coverUrl,
  disabled = false,
  onUpdated,
}: {
  localSeriesId: string;
  coverPath?: string;
  coverUrl?: string;
  disabled?: boolean;
  onUpdated: (detail: MangaLibrarySeriesDetail) => void;
}) {
  const [version, setVersion] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [useRemote, setUseRemote] = useState(false);
  const localUrl = coverPath
    ? `${getMangaLocalCoverUrl(localSeriesId)}&v=${version}`
    : undefined;
  const src = !useRemote && localUrl ? localUrl : coverUrl;

  const handleError = () => {
    if (!useRemote && localUrl && coverUrl) {
      setUseRemote(true);
      return;
    }
    setFailed(true);
  };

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
            onError={handleError}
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
              setUseRemote(false);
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
