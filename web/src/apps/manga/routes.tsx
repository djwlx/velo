import { useEffect, useLayoutEffect, useRef } from 'react';
import { useLocation } from 'wouter';

import { MangaDownloadPage } from './download';
import MangaManagementPage from './index';
import { OnlineSeriesPage } from './online-series';
import { MangaPreviewPage } from './preview';
import styles from './routes.module.scss';
import { LocalSeriesPage } from './series';

const SERIES_PATH = '/manga/series';
const DOWNLOAD_PATH = '/manga/download';
const ONLINE_SERIES_PATH = '/manga/online-series';
const PREVIEW_PATH = '/manga/preview';

export function MangaRoutes() {
  const [location] = useLocation();
  const isSeries =
    location === SERIES_PATH || location.startsWith(`${SERIES_PATH}/`);
  const isDownload =
    location === DOWNLOAD_PATH || location.startsWith(`${DOWNLOAD_PATH}/`);
  const isOnlineSeries =
    location === ONLINE_SERIES_PATH ||
    location.startsWith(`${ONLINE_SERIES_PATH}/`);
  const isPreview =
    location === PREVIEW_PATH || location.startsWith(`${PREVIEW_PATH}/`);
  const isSubPage = isSeries || isDownload || isOnlineSeries || isPreview;
  const savedScrollTopRef = useRef(0);

  // 返回漫画主页时恢复离开前的滚动位置。
  useLayoutEffect(() => {
    if (isSubPage) return;
    const scrollRoot =
      document.querySelector<HTMLElement>('[data-scroll-root]');
    if (!scrollRoot) return;
    scrollRoot.scrollTop = savedScrollTopRef.current;
  }, [isSubPage]);

  useEffect(() => {
    if (isSubPage) return;
    const scrollRoot =
      document.querySelector<HTMLElement>('[data-scroll-root]');
    if (!scrollRoot) return;
    const saveScrollTop = () => {
      savedScrollTopRef.current = scrollRoot.scrollTop;
    };
    scrollRoot.addEventListener('scroll', saveScrollTop, { passive: true });
    return () => scrollRoot.removeEventListener('scroll', saveScrollTop);
  }, [isSubPage]);

  return (
    <>
      <div
        className={isSubPage ? styles.hidden : undefined}
        aria-hidden={isSubPage || undefined}
      >
        <MangaManagementPage />
      </div>
      {isSeries ? <LocalSeriesPage /> : null}
      {isDownload ? <MangaDownloadPage /> : null}
      {isOnlineSeries ? <OnlineSeriesPage /> : null}
      {isPreview ? <MangaPreviewPage /> : null}
    </>
  );
}
