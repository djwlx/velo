import type { SemiIconComponent } from '@/lib/semi-icon';
import { IconArrowRight } from '@douyinfe/semi-icons';
import { Card } from '@douyinfe/semi-ui';
import clsx from 'clsx';
import { Link } from 'wouter';

import styles from './ShortcutCard.module.scss';

type ShortcutCardTone = 'blue' | 'purple' | 'orange';

interface ShortcutCardProps {
  href: string;
  title: string;
  description: string;
  icon: SemiIconComponent;
  tone: ShortcutCardTone;
}

export function ShortcutCard({
  href,
  title,
  description,
  icon: Icon,
  tone,
}: ShortcutCardProps) {
  return (
    <Link href={href} className={styles.link}>
      <Card shadows="hover" className={styles.card}>
        <div className={styles.body}>
          <span className={clsx(styles.icon, styles[tone])}>
            <Icon aria-hidden="true" />
          </span>
          <div className={styles.text}>
            <h3 className={styles.title}>{title}</h3>
            <p className={styles.description}>{description}</p>
          </div>
          <IconArrowRight className={styles.arrow} aria-hidden="true" />
        </div>
      </Card>
    </Link>
  );
}
