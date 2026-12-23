import { useEffect, useRef } from 'react';

export function useInfiniteScroll<T extends Element>({
  enabled,
  loading,
  onLoadMore,
}: {
  enabled: boolean;
  loading: boolean;
  onLoadMore: () => void | Promise<void>;
}) {
  const ref = useRef<T | null>(null);

  useEffect(() => {
    if (!enabled || loading) return;
    const target = ref.current;
    if (!target || typeof IntersectionObserver === 'undefined') return;

    const scrollRoot = target.closest('[data-scroll-root]');
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          void onLoadMore();
        }
      },
      {
        root: scrollRoot instanceof HTMLElement ? scrollRoot : null,
        rootMargin: '600px 0px',
        threshold: 0,
      }
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [enabled, loading, onLoadMore]);

  return ref;
}
