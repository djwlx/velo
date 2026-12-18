import { useState } from 'react';
import { Image } from '@douyinfe/semi-ui';

import { ResponsiveImagePreview } from '@/components/image-preview';
import { useInView } from '@/hooks/useInView';
import { getExternalGalleryImageUrl } from '@/services/integration';
import type { ExternalGalleryImage } from '@/services/integration';

import styles from './index.module.scss';

function GalleryImageItem({
  image,
  index,
  urls,
  onPreview,
}: {
  image: ExternalGalleryImage;
  index: number;
  urls: string[];
  onPreview: (index: number) => void;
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
          preview={false}
          onClick={() => onPreview(index)}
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
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const urls = images.map((image) => getExternalGalleryImageUrl(image.id));

  return (
    <>
      <div className={styles.imageGrid}>
        {images.map((image, index) => (
          <GalleryImageItem
            key={image.id}
            image={image}
            index={index}
            urls={urls}
            onPreview={setPreviewIndex}
          />
        ))}
      </div>
      <ResponsiveImagePreview
        visible={previewIndex !== null}
        src={urls}
        currentIndex={previewIndex ?? 0}
        onVisibleChange={(visible) => {
          if (!visible) setPreviewIndex(null);
        }}
        onChange={setPreviewIndex}
      />
    </>
  );
}
