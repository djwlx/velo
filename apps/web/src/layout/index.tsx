import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { useLocation } from 'wouter';

import { useUser } from '@/stores/user';
import { Header } from './header';
import { matchPath } from './utils';
import styles from './index.module.scss';

export interface LayoutProps {
  children: ReactNode;
  /** 这些路径下隐藏 Header */
  hideHeaderPaths?: string[];
}

export function Layout({ children, hideHeaderPaths = [] }: LayoutProps) {
  const refresh = useUser((state) => state.refresh);
  const [location] = useLocation();

  const showHeader = !matchPath(location, hideHeaderPaths);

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
        <div data-scroll-root className={styles.scroll}>
          {children}
        </div>
      </div>
    </div>
  );
}
