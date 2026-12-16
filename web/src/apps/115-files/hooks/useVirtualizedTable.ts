import { useEffect, useMemo, useState } from 'react';

interface VirtualizedScrollArgs {
  scrollDirection?: 'forward' | 'backward';
  scrollOffset?: number;
  scrollUpdateWasRequested?: boolean;
}

interface UseVirtualizedTableOptions {
  rowHeight: number;
  /** 页面头部、工具栏等固定高度，表格会填满剩余空间。 */
  heightOffset: number;
  itemCount: number;
  onLoadMore: () => void;
  minHeight?: number;
  /** 距离底部还剩多少屏时触发加载更多。 */
  preloadViewports?: number;
}

export function useVirtualizedTable({
  rowHeight,
  heightOffset,
  itemCount,
  onLoadMore,
  minHeight = 320,
  preloadViewports = 2,
}: UseVirtualizedTableOptions) {
  const [height, setHeight] = useState(() =>
    Math.max(minHeight, window.innerHeight - heightOffset)
  );
  // 容器宽度变化时 Semi 虚拟表格不会重新计算列宽，remount 一次让列宽跟随。
  const [resizeKey, setResizeKey] = useState(0);

  useEffect(() => {
    let timer: number | undefined;
    const updateHeight = () => {
      setHeight(Math.max(minHeight, window.innerHeight - heightOffset));
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        setResizeKey((current) => current + 1);
      }, 180);
    };
    window.addEventListener('resize', updateHeight);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', updateHeight);
    };
  }, [heightOffset, minHeight]);

  const virtualized = useMemo(
    () => ({
      itemSize: rowHeight,
      onScroll: ({
        scrollDirection,
        scrollOffset,
        scrollUpdateWasRequested,
      }: VirtualizedScrollArgs) => {
        if (
          scrollDirection !== 'forward' ||
          scrollUpdateWasRequested ||
          typeof scrollOffset !== 'number'
        ) {
          return;
        }
        const visibleRows = Math.ceil(height / rowHeight);
        const triggerOffset =
          (itemCount - visibleRows * preloadViewports) * rowHeight;
        if (scrollOffset >= triggerOffset) {
          onLoadMore();
        }
      },
    }),
    [height, itemCount, onLoadMore, preloadViewports, rowHeight]
  );

  return { height, virtualized, resizeKey };
}
