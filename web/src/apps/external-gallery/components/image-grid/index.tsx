import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, MouseEvent } from 'react';
import { Dropdown, Image } from '@douyinfe/semi-ui';
import {
  IconCopy,
  IconImage,
  IconLikeHeart,
  IconLink,
} from '@douyinfe/semi-icons';

import { ResponsiveImagePreview } from '@/components/image-preview';
import { useInView } from '@/hooks/useInView';
import { toast } from '@/lib/toast';
import { getExternalGalleryImageUrl } from '@/services/integration';
import type { ExternalGalleryImage } from '@/services/integration';
import { copyImage, copyText } from '@/utils/clipboard';

import { getGalleryImageRemoteUrl } from '../../utils';
import { useMasonryColumns } from './useMasonry';
import styles from './index.module.scss';

const DOUBLE_CLICK_DELAY = 220;
const LIKE_BURST_DURATION = 760;

type GalleryContextMenu = {
  image: ExternalGalleryImage;
  x: number;
  y: number;
};

type LikeBurst = {
  key: number;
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
  const burstTimer = useRef<number | null>(null);
  const burstId = useRef(0);
  const [likeBurst, setLikeBurst] = useState<LikeBurst | null>(null);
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
      if (burstTimer.current !== null) {
        window.clearTimeout(burstTimer.current);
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

  const handleDoubleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (!onToggleFavorite) return;
    if (previewTimer.current !== null) {
      window.clearTimeout(previewTimer.current);
      previewTimer.current = null;
    }
    if (!image.favorite) {
      const rect = event.currentTarget.getBoundingClientRect();
      const hasPoint = event.clientX !== 0 || event.clientY !== 0;
      const x = hasPoint ? event.clientX - rect.left : rect.width / 2;
      const y = hasPoint ? event.clientY - rect.top : rect.height / 2;
      burstId.current += 1;
      if (burstTimer.current !== null) {
        window.clearTimeout(burstTimer.current);
      }
      setLikeBurst({
        key: burstId.current,
        x: Math.min(Math.max(x, 0), rect.width),
        y: Math.min(Math.max(y, 0), rect.height),
      });
      burstTimer.current = window.setTimeout(() => {
        setLikeBurst(null);
        burstTimer.current = null;
      }, LIKE_BURST_DURATION);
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
        {likeBurst ? (
          <span
            key={likeBurst.key}
            className={styles.likeBurst}
            style={
              {
                '--burst-x': `${likeBurst.x}px`,
                '--burst-y': `${likeBurst.y}px`,
              } as CSSProperties
            }
            aria-hidden="true"
          >
            <IconLikeHeart className={styles.likeBurstIcon} />
          </span>
        ) : null}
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
  const contextMenuCopyUrl = contextMenuImage
    ? getGalleryImageRemoteUrl(contextMenuImage)
    : undefined;
  const contextMenuImageUrl = contextMenuImage
    ? getExternalGalleryImageUrl(contextMenuImage.id)
    : undefined;
  const anchorStyle = contextMenu
    ? ({
        '--menu-x': `${contextMenu.x}px`,
        '--menu-y': `${contextMenu.y}px`,
      } as CSSProperties)
    : undefined;

  const handleCopyLink = async (url: string) => {
    const copied = await copyText(url);
    toast.add({
      type: copied ? 'success' : 'error',
      title: copied ? '链接已复制' : '复制链接失败',
    });
  };

  const handleCopyImage = async (url: string) => {
    const copied = await copyImage(url);
    toast.add({
      type: copied ? 'success' : 'error',
      title: copied ? '图片已复制' : '复制图片失败',
    });
  };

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
              {contextMenuImageUrl ? (
                <Dropdown.Item
                  icon={<IconCopy />}
                  onClick={() => {
                    void handleCopyImage(contextMenuImageUrl);
                    setContextMenu(null);
                  }}
                >
                  复制图片
                </Dropdown.Item>
              ) : null}
              {contextMenuCopyUrl ? (
                <Dropdown.Item
                  icon={<IconLink />}
                  onClick={() => {
                    void handleCopyLink(contextMenuCopyUrl);
                    setContextMenu(null);
                  }}
                >
                  复制链接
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
