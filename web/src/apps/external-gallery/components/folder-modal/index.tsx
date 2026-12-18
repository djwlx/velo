import { IconLoading } from '@douyinfe/semi-icons';
import { Modal, Tag } from '@douyinfe/semi-ui';

import type {
  ExternalGalleryFolder,
  ExternalGalleryImage,
} from '@/services/integration';

import { GalleryImageGrid } from '../image-grid';
import styles from './index.module.scss';

export function FolderModal({
  target,
  images,
  loading,
  onClose,
}: {
  target: ExternalGalleryFolder | null;
  images: ExternalGalleryImage[];
  loading: boolean;
  onClose: () => void;
}) {
  return (
    <Modal
      visible={target !== null}
      title={target ? target.title || target.seriesId : '图库文件夹'}
      centered
      width={960}
      footer={null}
      onCancel={onClose}
    >
      {loading ? (
        <div className={styles.modalLoading} aria-label="加载文件夹中">
          <IconLoading spin size="large" />
        </div>
      ) : (
        <div className={styles.modalContent}>
          {target ? (
            <div className={styles.modalMeta}>
              <Tag color="blue">{target.providerName}</Tag>
              <span>{target.date}</span>
              <span>{target.imageCount} 张图片</span>
            </div>
          ) : null}
          {images.length ? (
            <GalleryImageGrid images={images} />
          ) : (
            <p className={styles.emptyHint}>暂无图片</p>
          )}
        </div>
      )}
    </Modal>
  );
}
