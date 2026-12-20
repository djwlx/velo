import { useEffect, useMemo, useState } from 'react';
import { clsx } from 'clsx';
import { Tooltip } from '@douyinfe/semi-ui';

import type { ExternalGalleryDateGroup } from '@/services/integration';

import styles from './index.module.scss';

type TimelineMonth = {
  key: string;
  month: string;
  date: string;
};

type TimelineYear = {
  year: string;
  firstDate: string;
  months: TimelineMonth[];
};

function buildTimeline(groups: ExternalGalleryDateGroup[]): TimelineYear[] {
  const years = new Map<string, TimelineYear>();
  for (const group of groups) {
    const [year, month] = group.date.split('-');
    if (!year || !month) continue;
    let entry = years.get(year);
    if (!entry) {
      entry = { year, firstDate: group.date, months: [] };
      years.set(year, entry);
    }
    if (!entry.months.some((item) => item.month === month)) {
      entry.months.push({
        key: `${year}-${month}`,
        month,
        date: group.date,
      });
    }
  }
  return [...years.values()];
}

function getScrollRoot(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[data-scroll-root]');
}

export function GalleryTimeline({
  groups,
}: {
  groups: ExternalGalleryDateGroup[];
}) {
  const [activeDate, setActiveDate] = useState<string | null>(null);
  const years = useMemo(() => buildTimeline(groups), [groups]);

  useEffect(() => {
    if (!groups.length) {
      setActiveDate(null);
      return;
    }

    const scrollRoot = getScrollRoot();
    let frame = 0;
    const updateActive = () => {
      frame = 0;
      const rootTop = scrollRoot ? scrollRoot.getBoundingClientRect().top : 0;
      const threshold = rootTop + 120;
      let current = groups[0]?.date ?? null;
      for (const group of groups) {
        const element = document.getElementById(`gallery-date-${group.date}`);
        if (!element) continue;
        if (element.getBoundingClientRect().top <= threshold) {
          current = group.date;
        } else {
          break;
        }
      }
      setActiveDate((previous) => (previous === current ? previous : current));
    };
    const handleScroll = () => {
      if (!frame) frame = requestAnimationFrame(updateActive);
    };

    const target: HTMLElement | Window = scrollRoot ?? window;
    target.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleScroll);
    updateActive();

    return () => {
      if (frame) cancelAnimationFrame(frame);
      target.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleScroll);
    };
  }, [groups]);

  const activeDateValue =
    activeDate && groups.some((group) => group.date === activeDate)
      ? activeDate
      : groups[0]?.date;
  const [activeYear, activeMonth] = activeDateValue?.split('-') ?? [];

  if (!groups.length) return null;

  const scrollToDate = (date: string) => {
    const target = document.getElementById(`gallery-date-${date}`);
    if (!target) return;
    setActiveDate(date);
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <nav className={styles.timeline} aria-label="图库时间线">
      {years.map((entry) => {
        const yearActive = entry.year === activeYear;
        return (
          <div key={entry.year} className={styles.yearGroup}>
            <button
              type="button"
              className={clsx(
                styles.yearLabel,
                yearActive && styles.yearLabelActive
              )}
              aria-current={yearActive ? 'true' : undefined}
              onClick={() => scrollToDate(entry.firstDate)}
            >
              {entry.year}
            </button>
            <div className={styles.months}>
              {entry.months.map((month) => {
                const active = yearActive && month.month === activeMonth;
                const label = `${entry.year}年${Number(month.month)}月`;
                return (
                  <Tooltip
                    key={month.key}
                    content={label}
                    position="left"
                    spacing={8}
                  >
                    <button
                      type="button"
                      className={clsx(
                        styles.monthDot,
                        active && styles.monthDotActive
                      )}
                      aria-label={`跳转到 ${label}`}
                      aria-current={active ? 'true' : undefined}
                      onClick={() => scrollToDate(month.date)}
                    />
                  </Tooltip>
                );
              })}
            </div>
          </div>
        );
      })}
    </nav>
  );
}
