import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { useLocation } from 'wouter';

import { useUser } from '@/stores/user';
import { Header } from './header';
import { Sidebar } from './sidebar';
import styles from './index.module.scss';

const DEFAULT_SIDEBAR_PATHS = ['/setting'];

export interface LayoutProps {
  children: ReactNode;
  /** 这些路径下隐藏 Header */
  hideHeaderPaths?: string[];
  /** 只在需要 Sidebar 的路径下展示，默认 ['/setting'] */
  sidebarPaths?: string[];
}

function matchPath(path: string, patterns: string[]): boolean {
  return patterns.some((pattern) =>
    pattern === '/'
      ? path === '/'
      : path === pattern || path.startsWith(`${pattern}/`)
  );
}

export function Layout({
  children,
  hideHeaderPaths = [],
  sidebarPaths = DEFAULT_SIDEBAR_PATHS,
}: LayoutProps) {
  const refresh = useUser((state) => state.refresh);
  const [location] = useLocation();

  const showHeader = !matchPath(location, hideHeaderPaths);
  const showSidebar = matchPath(location, sidebarPaths);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return (
    <div className={styles.root}>
      {showHeader ? (
        <div className={styles.header}>
          <Header />
        </div>
      ) : null}
      <div className={styles.content}>
        {showSidebar ? (
          <aside className={styles.sidebar}>
            <Sidebar />
          </aside>
        ) : null}
        <div data-scroll-root className={styles.scroll}>
          {children}
        </div>
      </div>
    </div>
  );
}
