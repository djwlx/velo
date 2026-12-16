import Card from '@douyinfe/semi-ui/lib/es/card';
import { Link } from 'wouter';

import styles from './index.module.scss';

import type { ReactNode } from 'react';
import { clsx } from 'clsx';
import { IconArrowRight } from '@douyinfe/semi-icons';

type ShortcutCardTone = 'blue' | 'purple' | 'orange';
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
            <h3>{props.title}</h3>
            <p>{props.description}</p>
          </div>
          <IconArrowRight className={styles.arrow} aria-hidden="true" />
        </div>
      </Card>
    </Link>
  );
}
