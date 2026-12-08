import { useEffect, useRef } from 'react';

export interface LoadMoreProps {
  hasMore: boolean;
  loading: boolean;
  onLoad: () => void;
}

export function LoadMore({ hasMore, loading, onLoad }: LoadMoreProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node || !hasMore || loading) return;
    const root = node.closest('[data-scroll-root]');
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) onLoad();
      },
      { root, rootMargin: '120px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, loading, onLoad]);

  return (
    <div ref={ref} style={{ textAlign: 'center', padding: 12 }}>
      {loading ? '加载中…' : hasMore ? '滚动加载更多' : ''}
    </div>
  );
}
