import {
  Container,
  Controls,
  ErrorDialog,
  FullscreenButton,
  Hotkey,
  MuteButton,
  PlayButton,
  StatusAnnouncer,
  Time,
  TimeSlider,
} from '@videojs/react';
import {
  FullscreenEnterIcon,
  FullscreenExitIcon,
  PauseIcon,
  PlayIcon,
  VolumeHighIcon,
  VolumeLowIcon,
  VolumeOffIcon,
} from '@videojs/react/icons';
import { Video } from '@videojs/react/video';

import { Player } from './create-player';
import type { VideoPlayerProps } from './types';

import styles from './index.module.scss';

/** 默认配置的播放器，控制条由基础控件自行组合；`children` 可追加自定义控件。 */
export function VideoPlayer({
  src,
  type,
  poster,
  autoPlay = false,
  className,
  children,
}: VideoPlayerProps) {
  return (
    <Player key={src}>
      <Container
        className={[styles.player, className].filter(Boolean).join(' ')}
      >
        <Video
          className={styles.video}
          autoPlay={autoPlay}
          playsInline
          preload="metadata"
          poster={poster}
          src={type ? undefined : src}
        >
          {type ? <source src={src} type={type} /> : null}
        </Video>

        <Controls.Root>
          <Controls.Content className={styles.controls}>
            <PlayButton
              className={styles.button}
              render={(props, state) => (
                <button {...props}>
                  {state.paused ? <PlayIcon /> : <PauseIcon />}
                </button>
              )}
            />
            <MuteButton
              className={styles.button}
              render={(props, state) => (
                <button {...props}>
                  {state.volumeLevel === 'off' ? (
                    <VolumeOffIcon />
                  ) : state.volumeLevel === 'low' ? (
                    <VolumeLowIcon />
                  ) : (
                    <VolumeHighIcon />
                  )}
                </button>
              )}
            />
            <Time.Value type="current" className={styles.time} />
            <TimeSlider.Root className={styles.timeSlider}>
              <TimeSlider.Track className={styles.track}>
                <TimeSlider.Buffer className={styles.buffer} />
                <TimeSlider.Fill className={styles.fill} />
              </TimeSlider.Track>
              <TimeSlider.Thumb className={styles.thumb} />
            </TimeSlider.Root>
            <Time.Value type="remaining" toggle className={styles.time} />
            {children}
            <FullscreenButton
              className={styles.button}
              render={(props, state) => (
                <button {...props}>
                  {state.fullscreen ? (
                    <FullscreenExitIcon />
                  ) : (
                    <FullscreenEnterIcon />
                  )}
                </button>
              )}
            />
          </Controls.Content>
        </Controls.Root>

        <Hotkey keys="Space" action="togglePaused" />
        <Hotkey keys="m" action="toggleMuted" />
        <Hotkey keys="f" action="toggleFullscreen" />
        <Hotkey keys="ArrowLeft" action="seekStep" value={-10} />
        <Hotkey keys="ArrowRight" action="seekStep" value={10} />

        <StatusAnnouncer />

        <ErrorDialog.Root>
          <ErrorDialog.Popup className={styles.error}>
            <ErrorDialog.Title />
            <ErrorDialog.Description />
            <ErrorDialog.Close className={styles.errorClose} />
          </ErrorDialog.Popup>
        </ErrorDialog.Root>
      </Container>
    </Player>
  );
}
