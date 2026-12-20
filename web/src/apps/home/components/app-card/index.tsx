import { Card, Typography } from '@douyinfe/semi-ui';
import { Link } from 'wouter';

import styles from './index.module.scss';

import type { ReactNode } from 'react';
import { clsx } from 'clsx';
import { IconArrowRight } from '@douyinfe/semi-icons';

type ShortcutCardTone = 'blue' | 'purple' | 'orange' | 'green';
interface AppCardProps {
  href: string;
  title: string;
  description: string;
  icon: ReactNode;
  tone: ShortcutCardTone;
}

export function AppCard(props: AppCardProps) {
  const { href, title, tone } = props;
  return (
    <Link href={href} className={styles.link} aria-label={title}>
      <Card shadows="hover">
        <div className={styles.body}>
          <div className={clsx(styles.icon, styles[tone])}>{props.icon}</div>
          <div className={styles.text}>
            <Typography.Text
              strong
              ellipsis={{ showTooltip: true }}
              className={styles.title}
            >
              {props.title}
            </Typography.Text>
            <Typography.Text
              type="secondary"
              size="small"
              ellipsis={{ showTooltip: true }}
              className={styles.description}
            >
              {props.description}
            </Typography.Text>
          </div>
          <IconArrowRight className={styles.arrow} aria-hidden="true" />
        </div>
      </Card>
    </Link>
  );
}
