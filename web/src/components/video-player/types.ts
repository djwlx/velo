import type { ReactEventHandler, ReactNode } from 'react';

export interface VideoPlayerProps {
  src: string;
  type?: string;
  poster?: string;
  autoPlay?: boolean;
  /** 播放器根节点（皮肤容器）的尺寸类，通常传 width/height 100%。 */
  className?: string;
  /** 渲染在播放器表面内的自定义层，位于画面之上、默认控件之下，随播放器一起全屏。 */
  children?: ReactNode;
  /** 媒体加载失败（如 404 / 解码失败）时触发，与随机图片页的 onError 对齐。 */
  onError?: ReactEventHandler<HTMLVideoElement>;
}
