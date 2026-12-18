import { useEffect, useRef, useState } from 'react';

type UseInViewOptions = {
  rootMargin?: string;
};

/** 元素首次进入滚动容器视窗后返回 true，用于按需挂载图片等重资源。 */
export function useInView<T extends Element>(options: UseInViewOptions = {}) {
  const { rootMargin = '200px 0px' } = options;
  const ref = useRef<T | null>(null);
  const [inView, setInView] = useState(
    () => typeof IntersectionObserver === 'undefined'
  );

  useEffect(() => {
    if (inView) return;
    const target = ref.current;
    if (!target) return;

    const scrollRoot = target.closest('[data-scroll-root]');
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        setInView(true);
        observer.disconnect();
      },
      {
        root: scrollRoot instanceof HTMLElement ? scrollRoot : null,
        rootMargin,
        threshold: 0,
      }
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [inView, rootMargin]);

  return { ref, inView };
}
