import type { ReactNode } from 'react';
import { Card, Typography } from '@douyinfe/semi-ui';

import styles from './index.module.scss';

export function StatCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
}) {
  return (
    <Card bordered={false} shadows="hover" className={styles.card}>
      <div className={styles.content}>
        <Typography.Text type="tertiary" size="small">
          {label}
        </Typography.Text>
        <Typography.Title heading={3} className={styles.value}>
          {value}
        </Typography.Title>
        {hint ? (
          <Typography.Text type="tertiary" size="small">
            {hint}
          </Typography.Text>
        ) : null}
      </div>
    </Card>
  );
}
