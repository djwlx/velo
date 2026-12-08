import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { useLocation } from 'wouter';

import { useUser } from '@/stores/user';
import { Header } from './header';
import { Sidebar } from './sidebar';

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
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        height: '100dvh',
        overflow: 'hidden',
      }}
    >
      {showHeader ? (
        <div style={{ flexShrink: 0 }}>
          <Header />
        </div>
      ) : null}
      <div
        style={{
          display: 'flex',
          flex: 1,
          minHeight: 0,
          overflow: 'hidden',
        }}
      >
        {showSidebar ? (
          <aside
            style={{
              width: 256,
              flexShrink: 0,
              height: '100%',
              overflowY: 'auto',
            }}
          >
            <Sidebar />
          </aside>
        ) : null}
        <div
          data-scroll-root
          style={{
            flex: 1,
            minWidth: 0,
            height: '100%',
            overflowY: 'auto',
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
