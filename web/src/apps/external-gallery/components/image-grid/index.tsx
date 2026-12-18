import { Image } from '@douyinfe/semi-ui';

import { getExternalGalleryImageUrl } from '@/services/integration';
import type { ExternalGalleryImage } from '@/services/integration';

import styles from './index.module.scss';

export function GalleryImageGrid({ images }: { images: ExternalGalleryImage[] }) {
  const urls = images.map((image) => getExternalGalleryImageUrl(image.id));
  return (
    <div className={styles.imageGrid}>
      {images.map((image, index) => (
        <Image
          key={image.id}
          src={urls[index] as string}
          alt={image.title || `图片 ${image.position + 1}`}
          className={styles.thumb}
          imgCls={styles.thumbImg}
          loading="lazy"
          preview={{ src: urls, currentIndex: index }}
        />
      ))}
    </div>
  );
}
