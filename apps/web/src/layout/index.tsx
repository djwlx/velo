import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { useLocation } from 'wouter';

import { useUser } from '@/stores/user';
import { Header } from './Header';
import { matchPath } from './utils';
import styles from './index.module.scss';
import { clsx } from 'clsx';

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
    <div>
      {showHeader && <Header />}
      <div
        data-scroll-root
        className={clsx(styles.scroll, !showHeader && styles.full)}
      >
        {children}
      </div>
    </div>
  );
}
