import { useEffect, useState, type CSSProperties } from 'react';
import { useCallback, type SyntheticEvent } from 'react';
import { Video, VideoSkin } from '@videojs/react/video';

import { useOrientationVideoPlayer } from '../create-player';
import type { VideoPlayerProps } from '../types';
import { LongPressSpeedGesture } from './LongPressSpeedGesture';

const surfaceStyle = {
  '--media-object-fit': 'contain',
  '--media-object-position': 'center',
} as CSSProperties;

export function PlayerSurface({
  src,
  type,
  poster,
  autoPlay = false,
  autoFullScreen = false,
}: VideoPlayerProps) {
  const store = useOrientationVideoPlayer();
  const started = useOrientationVideoPlayer((state) => state.started);
  const shouldAutoFullScreen = autoPlay && autoFullScreen;
  const [isLandscape, setIsLandscape] = useState(false);

  useEffect(() => {
    store.setOrientationLockType(isLandscape ? 'landscape' : 'any');
  }, [isLandscape, store]);

  const handleLoadedMetadata = (event: SyntheticEvent<HTMLVideoElement>) => {
    const video = event.currentTarget;
    setIsLandscape(
      video.videoWidth > video.videoHeight && video.videoWidth > 0
    );
  };

  const handlePlay = useCallback(
    (_event: SyntheticEvent<HTMLVideoElement>) => {
      void store.requestFullscreen().catch(() => undefined);
    },
    [store]
  );

  return (
    <VideoSkin style={surfaceStyle}>
      <Video
        style={{ visibility: started ? 'visible' : 'hidden' }}
        autoPlay={autoPlay}
        onLoadedMetadata={handleLoadedMetadata}
        onPlay={shouldAutoFullScreen ? handlePlay : undefined}
        playsInline={!shouldAutoFullScreen}
        preload="metadata"
        poster={poster}
        src={type ? undefined : src}
      >
        {type ? <source src={src} type={type} /> : null}
      </Video>
      <LongPressSpeedGesture />
    </VideoSkin>
  );
}
