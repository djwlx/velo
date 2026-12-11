import type { ReactNode } from 'react';

export interface VideoPlayerProps {
  src: string;
  type?: string;
  poster?: string;
  autoPlay?: boolean;
  className?: string;
  /** 追加到默认控制条末尾、全屏按钮之前的自定义控件。 */
  children?: ReactNode;
}
