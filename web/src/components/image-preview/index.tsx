import { useEffect } from 'react';
import { ImagePreview } from '@douyinfe/semi-ui';
import type { PreviewProps } from '@douyinfe/semi-ui/lib/es/image/interface';

import styles from './index.module.scss';

type ResponsiveImagePreviewProps = Omit<PreviewProps, 'previewCls'>;

export function ResponsiveImagePreview({
  visible,
  ...props
}: ResponsiveImagePreviewProps) {
  // Semi 在 StrictMode 下首次挂载时把预览容器尺寸读成 0，导致初始缩放落到最小档（0.1）；
  // 打开后触发一次 resize，让它按真实容器尺寸重新计算适配缩放。
  useEffect(() => {
    if (!visible) return;
    const frame = requestAnimationFrame(() => {
      window.dispatchEvent(new Event('resize'));
    });
    return () => cancelAnimationFrame(frame);
  }, [visible]);

  return (
    <ImagePreview {...props} visible={visible} previewCls={styles.preview} />
  );
}
