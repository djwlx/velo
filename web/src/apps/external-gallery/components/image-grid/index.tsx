import { Image } from '@douyinfe/semi-ui';

import { useInView } from '@/hooks/useInView';
import { getExternalGalleryImageUrl } from '@/services/integration';
import type { ExternalGalleryImage } from '@/services/integration';

import styles from './index.module.scss';

function GalleryImageItem({
  image,
  index,
  urls,
}: {
  image: ExternalGalleryImage;
  index: number;
  urls: string[];
}) {
  const { ref, inView } = useInView<HTMLDivElement>();

  return (
    <div ref={ref} className={styles.thumbSlot}>
      {inView ? (
        <Image
          src={urls[index] as string}
          alt={image.title || `图片 ${image.position + 1}`}
          className={styles.thumb}
          imgCls={styles.thumbImg}
          loading="lazy"
          decoding="async"
          preview={{ src: urls, currentIndex: index }}
        />
      ) : null}
    </div>
  );
}

export function GalleryImageGrid({
  images,
}: {
  images: ExternalGalleryImage[];
}) {
  const urls = images.map((image) => getExternalGalleryImageUrl(image.id));
  return (
    <div className={styles.imageGrid}>
      {images.map((image, index) => (
        <GalleryImageItem
          key={image.id}
          image={image}
          index={index}
          urls={urls}
        />
      ))}
    </div>
  );
}
