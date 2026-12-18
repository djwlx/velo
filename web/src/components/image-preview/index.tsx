import { ImagePreview } from '@douyinfe/semi-ui';
import type { PreviewProps } from '@douyinfe/semi-ui/lib/es/image/interface';

import styles from './index.module.scss';

type ResponsiveImagePreviewProps = Omit<PreviewProps, 'previewCls'>;

export function ResponsiveImagePreview(props: ResponsiveImagePreviewProps) {
  return <ImagePreview {...props} previewCls={styles.preview} />;
}
