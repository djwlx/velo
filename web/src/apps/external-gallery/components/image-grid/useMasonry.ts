import { useEffect, useMemo, useRef, useState } from 'react';

const MIN_COLUMN_WIDTH = 190;
const COLUMN_GAP = 12;

function getColumnCount(width: number): number {
  if (width <= 0) return 4;
  const count = Math.floor(
    (width + COLUMN_GAP) / (MIN_COLUMN_WIDTH + COLUMN_GAP)
  );
  return Math.min(8, Math.max(2, count));
}

function getHeightScore(item: { width?: number; height?: number }): number {
  if (item.width && item.height && item.width > 0) {
    return item.height / item.width;
  }
  return 4 / 3;
}

export function useMasonryColumns(
  items: Array<{ id: number; width?: number; height?: number }>
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [columnCount, setColumnCount] = useState(4);

  useEffect(() => {
    const target = containerRef.current;
    if (!target) return;
    const update = () => {
      setColumnCount(getColumnCount(target.clientWidth));
    };
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(update);
    observer.observe(target);
    return () => observer.disconnect();
  }, []);

  const columns = useMemo(() => {
    const buckets: number[][] = Array.from({ length: columnCount }, () => []);
    const heights = new Array<number>(columnCount).fill(0);
    for (const [index, item] of items.entries()) {
      let target = 0;
      for (let column = 1; column < columnCount; column += 1) {
        if ((heights[column] ?? 0) < (heights[target] ?? 0)) target = column;
      }
      (buckets[target] as number[]).push(index);
      heights[target] = (heights[target] ?? 0) + getHeightScore(item) + 0.08;
    }
    return buckets;
  }, [columnCount, items]);

  return { containerRef, columns };
}
