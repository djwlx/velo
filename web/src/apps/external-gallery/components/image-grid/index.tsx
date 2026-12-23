import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, MouseEvent } from 'react';
import { Dropdown, Image } from '@douyinfe/semi-ui';
import { IconImage, IconLikeHeart } from '@douyinfe/semi-icons';

import { ResponsiveImagePreview } from '@/components/image-preview';
import { useInView } from '@/hooks/useInView';
import { getExternalGalleryImageUrl } from '@/services/integration';
import type { ExternalGalleryImage } from '@/services/integration';

import { useMasonryColumns } from './useMasonry';
import styles from './index.module.scss';

const DOUBLE_CLICK_DELAY = 220;

type GalleryContextMenu = {
  image: ExternalGalleryImage;
  x: number;
  y: number;
};

function GalleryImageItem({
  image,
  index,
  url,
  onPreview,
  onToggleFavorite,
  onContextMenu,
}: {
  image: ExternalGalleryImage;
  index: number;
  url: string;
  onPreview: (index: number) => void;
  onToggleFavorite?: (image: ExternalGalleryImage) => void;
  onContextMenu: (image: ExternalGalleryImage, event: MouseEvent) => void;
}) {
  const { ref, inView } = useInView<HTMLDivElement>();
  const previewTimer = useRef<number | null>(null);
  const label = image.title || `图片 ${image.position + 1}`;
  const aspectRatio =
    image.width && image.height
      ? `${image.width} / ${image.height}`
      : undefined;
  const slotStyle = aspectRatio
    ? ({ '--aspect-ratio': aspectRatio } as CSSProperties)
    : undefined;

  useEffect(
    () => () => {
      if (previewTimer.current !== null) {
        window.clearTimeout(previewTimer.current);
      }
    },
    []
  );

  const handleClick = () => {
    if (!onToggleFavorite) {
      onPreview(index);
      return;
    }
    if (previewTimer.current !== null) {
      window.clearTimeout(previewTimer.current);
      previewTimer.current = null;
      return;
    }
    previewTimer.current = window.setTimeout(() => {
      previewTimer.current = null;
      onPreview(index);
    }, DOUBLE_CLICK_DELAY);
  };

  const handleDoubleClick = () => {
    if (!onToggleFavorite) return;
    if (previewTimer.current !== null) {
      window.clearTimeout(previewTimer.current);
      previewTimer.current = null;
    }
    onToggleFavorite(image);
  };

  return (
    <div
      ref={ref}
      className={styles.masonryItem}
      onContextMenu={(event) => onContextMenu(image, event)}
    >
      <button
        type="button"
        className={`${styles.thumbButton}${
          image.favorite ? ` ${styles.thumbButtonFavorite}` : ''
        }`}
        aria-label={`预览 ${label}`}
        onClick={handleClick}
        onDoubleClick={handleDoubleClick}
      >
        <div className={styles.thumbSlot} style={slotStyle}>
          {inView ? (
            <Image
              src={url}
              alt={label}
              className={styles.thumb}
              imgCls={styles.thumbImg}
              loading="lazy"
              decoding="async"
              preview={false}
            />
          ) : null}
        </div>
        {image.favorite ? (
          <span className={styles.favoriteBadge} aria-hidden="true">
            <IconLikeHeart size="small" />
          </span>
        ) : null}
      </button>
    </div>
  );
}

export function GalleryImageGrid({
  images,
  onToggleFavorite,
  onOpenAlbum,
}: {
  images: ExternalGalleryImage[];
  onToggleFavorite?: (image: ExternalGalleryImage) => void;
  onOpenAlbum?: (image: ExternalGalleryImage) => void;
}) {
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const [contextMenu, setContextMenu] = useState<GalleryContextMenu | null>(
    null
  );
  const urls = useMemo(
    () => images.map((image) => getExternalGalleryImageUrl(image.id)),
    [images]
  );
  const { containerRef, columns } = useMasonryColumns(images);

  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (
        target instanceof Element &&
        target.closest(`.${styles.contextMenu}`)
      ) {
        return;
      }
      close();
    };
    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('resize', close);
    window.addEventListener('blur', close);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('resize', close);
      window.removeEventListener('blur', close);
    };
  }, [contextMenu]);

  const handleContextMenu = (
    image: ExternalGalleryImage,
    event: MouseEvent
  ) => {
    if (!onToggleFavorite && !onOpenAlbum) return;
    event.preventDefault();
    setContextMenu({ image, x: event.clientX, y: event.clientY });
  };

  const contextMenuImage = contextMenu?.image;
  const anchorStyle = contextMenu
    ? ({
        '--menu-x': `${contextMenu.x}px`,
        '--menu-y': `${contextMenu.y}px`,
      } as CSSProperties)
    : undefined;

  return (
    <>
      <div ref={containerRef} className={styles.masonry}>
        {columns.map((column, columnIndex) => (
          <div key={columnIndex} className={styles.masonryColumn}>
            {column.map((index) => {
              const image = images[index];
              if (!image) return null;
              return (
                <GalleryImageItem
                  key={image.id}
                  image={image}
                  index={index}
                  url={urls[index] as string}
                  onPreview={setPreviewIndex}
                  onToggleFavorite={onToggleFavorite}
                  onContextMenu={handleContextMenu}
                />
              );
            })}
          </div>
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
      {contextMenu && contextMenuImage ? (
        <Dropdown
          trigger="custom"
          visible
          position="bottomLeft"
          spacing={2}
          clickToHide
          onVisibleChange={(visible) => {
            if (!visible) setContextMenu(null);
          }}
          render={
            <Dropdown.Menu className={styles.contextMenu}>
              {onToggleFavorite ? (
                <Dropdown.Item
                  icon={<IconLikeHeart />}
                  onClick={() => {
                    onToggleFavorite(contextMenuImage);
                    setContextMenu(null);
                  }}
                >
                  {contextMenuImage.favorite ? '取消喜欢' : '添加到我喜欢'}
                </Dropdown.Item>
              ) : null}
              {onOpenAlbum ? (
                <Dropdown.Item
                  icon={<IconImage />}
                  disabled={!contextMenuImage.seriesId}
                  onClick={() => {
                    onOpenAlbum(contextMenuImage);
                    setContextMenu(null);
                  }}
                >
                  查看对应相册
                </Dropdown.Item>
              ) : null}
            </Dropdown.Menu>
          }
        >
          <span
            className={styles.contextMenuAnchor}
            style={anchorStyle}
            aria-hidden="true"
          />
        </Dropdown>
      ) : null}
    </>
  );
}
