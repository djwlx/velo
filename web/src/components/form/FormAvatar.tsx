import { useState, type ReactNode } from 'react';
import { IconCamera, IconLoading } from '@douyinfe/semi-icons';
import Avatar from '@douyinfe/semi-ui/lib/es/avatar';
import Upload from '@douyinfe/semi-ui/lib/es/upload';
import { withField } from '@douyinfe/semi-ui/lib/es/form';

import { useAvatarSrc } from '@/hooks/useAvatarSrc';
import { toast } from '@/lib/toast';

import styles from './FormAvatar.module.scss';

const DEFAULT_MAX_FILE_SIZE = 50 * 1024 * 1024;
const DEFAULT_ACCEPTED_TYPES = [
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
] as const;
/** `Upload` 要求 `action` 必填，实际上传由 `customRequest` 接管。 */
const UNUSED_ACTION = '';

interface AvatarControlProps {
  /** Injected by `withField`. */
  value?: string;
  /** Injected by `withField`. */
  onChange?: (value: string) => void;
  disabled?: boolean;
  fallbackText?: string;
  acceptedTypes?: readonly string[];
  maxFileSize?: number;
  onUpload: (file: File) => Promise<string>;
  onUploadError?: (error: unknown) => void;
}

function AvatarControl({
  value,
  onChange,
  disabled,
  fallbackText = '头像',
  acceptedTypes = DEFAULT_ACCEPTED_TYPES,
  maxFileSize = DEFAULT_MAX_FILE_SIZE,
  onUpload,
  onUploadError,
}: AvatarControlProps) {
  const [uploading, setUploading] = useState(false);
  const avatarSrc = useAvatarSrc(value ?? '');
  const busy = disabled || uploading;

  const handleUploadError = (error: unknown) => {
    if (onUploadError) {
      onUploadError(error);
      return;
    }
    toast.add({ type: 'error', title: '头像上传失败，请重试' });
  };

  return (
    <Upload
      action={UNUSED_ACTION}
      accept={acceptedTypes.join(',')}
      maxSize={Math.floor(maxFileSize / 1024)}
      showUploadList={false}
      disabled={busy}
      customRequest={({ fileInstance, onSuccess, onError }) => {
        setUploading(true);
        void onUpload(fileInstance)
          .then((url) => {
            onChange?.(url);
            onSuccess(url);
            toast.add({ type: 'success', title: '头像更新成功' });
          })
          .catch((error) => {
            onError({});
            handleUploadError(error);
          })
          .finally(() => setUploading(false));
      }}
      onSizeError={() =>
        toast.add({
          type: 'error',
          title: `图片不能超过 ${Math.floor(maxFileSize / 1024 / 1024)} MB`,
        })
      }
    >
      <Avatar
        src={avatarSrc ?? undefined}
        alt={fallbackText}
        shape="circle"
        hoverMask={
          <div className={styles.hoverMask}>
            {uploading ? <IconLoading spin /> : <IconCamera />}
          </div>
        }
      >
        {fallbackText.slice(0, 2).toUpperCase()}
      </Avatar>
    </Upload>
  );
}

const AvatarField = withField(AvatarControl);

export type FormAvatarProps = AvatarControlProps & {
  field: string;
  label?: ReactNode;
  fieldClassName?: string;
};

/** Semi field wrapper around the avatar uploader. */
export const FormAvatar =
  AvatarField as unknown as React.ComponentType<FormAvatarProps>;
