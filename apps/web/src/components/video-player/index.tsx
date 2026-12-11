import '@videojs/react/video/skin.css';

import { Video, VideoSkin } from '@videojs/react/video';

import { Player } from './create-player';
import type { VideoPlayerProps } from './types';

/** 官方默认皮肤（VideoSkin）：外观与交互全部来自包内 skin.css，组件零自定义样式。
 * `children` 渲染在播放器表面内，位于画面之上、默认控件之下，随播放器一起全屏。 */
export function VideoPlayer({
  src,
  type,
  poster,
  autoPlay = false,
  className,
  children,
  onError,
}: VideoPlayerProps) {
  return (
    <Player key={src}>
      <VideoSkin className={className}>
        <Video
          autoPlay={autoPlay}
          playsInline
          preload="metadata"
          poster={poster}
          src={type ? undefined : src}
          onError={onError}
        >
          {type ? <source src={src} type={type} /> : null}
        </Video>
        {children}
      </VideoSkin>
    </Player>
  );
}
