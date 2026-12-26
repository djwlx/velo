import { useEffect, useLayoutEffect, useRef } from 'react';
import { useLocation } from 'wouter';

import ExternalGalleryAlbumPage from './album';
import ExternalGalleryPage from './index';
import styles from './routes.module.scss';

const ALBUM_PATH = '/external-gallery/album';

export function ExternalGalleryRoutes() {
  const [location] = useLocation();
  const isAlbum =
    location === ALBUM_PATH || location.startsWith(`${ALBUM_PATH}/`);
  const savedScrollTopRef = useRef(0);

  // 返回图库时恢复离开前的滚动位置，避免页面隐藏后滚动容器被重置。
  useLayoutEffect(() => {
    if (isAlbum) return;
    const scrollRoot =
      document.querySelector<HTMLElement>('[data-scroll-root]');
    if (!scrollRoot) return;
    scrollRoot.scrollTop = savedScrollTopRef.current;
  }, [isAlbum]);

  useEffect(() => {
    if (isAlbum) return;
    const scrollRoot =
      document.querySelector<HTMLElement>('[data-scroll-root]');
    if (!scrollRoot) return;
    const saveScrollTop = () => {
      savedScrollTopRef.current = scrollRoot.scrollTop;
    };
    scrollRoot.addEventListener('scroll', saveScrollTop, { passive: true });
    return () => scrollRoot.removeEventListener('scroll', saveScrollTop);
  }, [isAlbum]);

  return (
    <>
      <div
        className={isAlbum ? styles.hidden : undefined}
        aria-hidden={isAlbum || undefined}
      >
        <ExternalGalleryPage />
      </div>
      {isAlbum ? <ExternalGalleryAlbumPage /> : null}
    </>
  );
}
