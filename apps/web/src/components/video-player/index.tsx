import '@videojs/react/video/skin.css';

import { PlayerSession } from './components/PlayerSession';
import type { VideoPlayerProps } from './types';


export function VideoPlayer({
  className,
  autoPlay = false,
  autoFullScreen = false,
  ...props
}: VideoPlayerProps) {
  return (
    <div className={[undefined, className].filter(Boolean).join(' ')}>
      <PlayerSession
        key={JSON.stringify([props.src, props.type])}
        {...props}
        autoPlay={autoPlay}
        autoFullScreen={autoFullScreen}
      />
    </div>
  );
}
