import { useState } from 'react';
import { IconLoading, IconRefresh, IconTerminal } from '@douyinfe/semi-icons';
import {
  Button,
  DatePicker,
  Pagination,
  Select,
  Space,
} from '@douyinfe/semi-ui';
import { clsx } from 'clsx';

import { withAuth } from '@/components/permission';
import type { SystemLogLevel } from '@/services/log';

import { LogEntry } from './components/log-entry';
import { useSystemLogs } from './hooks/useSystemLogs';
import { LEVEL_META, SYSTEM_LOG_LEVELS, formatDateOnly } from './utils';
import styles from './index.module.scss';

const PAGE_SIZE_OPTIONS = [20, 50, 100];
const DEFAULT_PAGE_SIZE = 50;

function SystemLogsPage() {
  const [date, setDate] = useState(() => formatDateOnly());
  const [level, setLevel] = useState<SystemLogLevel | undefined>();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const { data, loading, error, refresh } = useSystemLogs(
    date,
    level,
    page,
    pageSize
  );

  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const levelCounts = data?.levelCounts;
  const availableDates = new Set(data?.availableDates ?? []);
  const allCount = levelCounts
    ? SYSTEM_LOG_LEVELS.reduce((sum, item) => sum + levelCounts[item], 0)
    : 0;
  const levelOptions = [
    {
      label: `全部${levelCounts ? ` (${allCount})` : ''}`,
      value: '',
    },
    ...SYSTEM_LOG_LEVELS.map((item) => ({
      label: `${LEVEL_META[item].label}${levelCounts ? ` (${levelCounts[item]})` : ''}`,
      value: item,
    })),
  ];

  const handleDateChange = (value: unknown, dateStr: unknown) => {
    const nextDate =
      typeof dateStr === 'string' && dateStr
        ? dateStr
        : value instanceof Date
          ? formatDateOnly(value)
          : undefined;
    if (!nextDate) return;
    setDate(nextDate);
    setPage(1);
  };

  const handleLevelChange = (value: unknown) => {
    const nextLevel =
      typeof value === 'string' && value
        ? (value as SystemLogLevel)
        : undefined;
    setLevel(nextLevel);
    setPage(1);
  };

  const handlePageSizeChange = (nextPageSize: number) => {
    setPageSize(nextPageSize);
    setPage(1);
  };

  return (
    <main className={styles.page}>
      <header className={styles.toolbar}>
        <div className={styles.heading}>
          <IconTerminal size="large" aria-hidden="true" />
          <div>
            <h1>系统日志</h1>
            <p>
              读取 data/logs 下的日志文件，当前 {date}，按时间倒序展示
              {data ? `，共 ${total} 条` : ''}
              ；日期中的圆点表示当天有日志
            </p>
          </div>
        </div>
        <Space wrap>
          <DatePicker
            className={styles.dateFilter}
            type="date"
            format="yyyy-MM-dd"
            value={date}
            showClear={false}
            insetLabel="日志日期"
            renderDate={(dayNumber, fullDate) => {
              const hasLog = fullDate ? availableDates.has(fullDate) : false;
              return (
                <span
                  className={clsx(styles.dateCell, hasLog && styles.hasLog)}
                >
                  {dayNumber}
                  <span className={styles.logDot} aria-hidden="true" />
                </span>
              );
            }}
            onChange={handleDateChange}
          />
          <Select
            className={styles.levelFilter}
            value={level ?? ''}
            optionList={levelOptions}
            insetLabel="日志等级"
            onChange={handleLevelChange}
          />
          <Button
            icon={<IconRefresh spin={loading} />}
            disabled={loading}
            onClick={refresh}
          >
            刷新
          </Button>
        </Space>
      </header>

      {error ? (
        <div className={styles.errorState} role="alert">
          <p>{error}</p>
          <Button onClick={refresh}>重新加载</Button>
        </div>
      ) : null}

      {loading && !data ? (
        <div className={styles.loadingState} aria-label="加载中">
          <IconLoading spin size="large" />
        </div>
      ) : null}

      {data && !error && !items.length && !loading ? (
        <div className={styles.emptyState}>
          <IconTerminal size="large" aria-hidden="true" />
          <p>
            {level
              ? `${date} 没有 ${LEVEL_META[level].label} 等级的日志`
              : `${date} 暂无系统日志`}
          </p>
          <p className={styles.emptyHint}>
            可切换日期查看其他日志，生产环境的日志会写入 data/logs 目录。
          </p>
        </div>
      ) : null}

      {items.length > 0 ? (
        <section
          className={clsx(styles.logList, loading && styles.loadingList)}
          aria-busy={loading}
        >
          {items.map((entry) => (
            <LogEntry key={entry.id} entry={entry} />
          ))}
        </section>
      ) : null}

      {data && total > 0 ? (
        <div className={styles.paginationRow}>
          <Pagination
            currentPage={page}
            pageSize={pageSize}
            total={total}
            showTotal
            showSizeChanger
            pageSizeOpts={PAGE_SIZE_OPTIONS}
            onPageChange={setPage}
            onPageSizeChange={handlePageSizeChange}
          />
        </div>
      ) : null}
    </main>
  );
}

export default withAuth(SystemLogsPage, { permission: 'admin' });
