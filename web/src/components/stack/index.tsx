import type { CSSProperties, ReactNode } from 'react';
import { clsx } from 'clsx';

import styles from './index.module.scss';

/** 纵向块级布局容器，宽度撑满父容器，避免 Semi Space 的 inline-flex 导致内容收缩居中。 */
export function Stack({
  children,
  spacing = 16,
  className,
}: {
  children: ReactNode;
  spacing?: number;
  className?: string;
}) {
  return (
    <div
      className={clsx(styles.stack, className)}
      style={{ '--stack-gap': `${spacing}px` } as CSSProperties}
    >
      {children}
    </div>
  );
}
