import { Card, Typography } from '@douyinfe/semi-ui';

import type { TaskStats } from '@/services/task';

import styles from './index.module.scss';

const STAT_ITEMS: Array<{
  key: keyof TaskStats;
  label: string;
  tone?: string;
}> = [
  { key: 'total', label: '全部任务' },
  { key: 'pending', label: '等待中' },
  { key: 'running', label: '运行中', tone: styles.running },
  { key: 'done', label: '已完成', tone: styles.done },
  { key: 'failed', label: '失败', tone: styles.failed },
];

export function TaskStatsPanel({ stats }: { stats?: TaskStats }) {
  return (
    <div className={styles.grid}>
      {STAT_ITEMS.map((item) => (
        <Card key={item.key} bordered={false} className={styles.card}>
          <Typography.Text type="tertiary" size="small">
            {item.label}
          </Typography.Text>
          <div className={`${styles.value} ${item.tone ?? ''}`}>
            {stats ? stats[item.key] : '-'}
          </div>
        </Card>
      ))}
    </div>
  );
}
