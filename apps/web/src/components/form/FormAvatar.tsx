import { useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import AvatarEditor, { type AvatarEditorRef } from 'react-avatar-editor';
import { IconEdit, IconLoading } from '@douyinfe/semi-icons';
import { Avatar, Modal } from '@douyinfe/semi-ui';
import { withField } from '@douyinfe/semi-ui/lib/es/form';

import { Button } from '@douyinfe/semi-ui';
import { useAvatarSrc } from '@/hooks/useAvatarSrc';
import { toast } from '@/lib/toast';


const DEFAULT_MAX_SOURCE_SIZE = 50 * 1024 * 1024;
const CROP_SIZE = 256;
const DEFAULT_ACCEPTED_TYPES = [
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
] as const;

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
  maxFileSize = DEFAULT_MAX_SOURCE_SIZE,
  onUpload,
  onUploadError,
}: AvatarControlProps) {
  const editorRef = useRef<AvatarEditorRef>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [source, setSource] = useState<File | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [scale, setScale] = useState(1.2);
  const [uploading, setUploading] = useState(false);
  const accept = acceptedTypes.join(',');
  const busy = disabled || uploading;
  const avatarSrc = useAvatarSrc(value ?? '');

  const closeEditor = () => {
    setDialogOpen(false);
    setSource(null);
    setScale(1.2);
  };

  const onFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    if (!acceptedTypes.includes(file.type)) {
      toast.add({ type: 'error', title: '请选择支持的图片格式' });
      return;
    }
    if (file.size > maxFileSize) {
      toast.add({
        type: 'error',
        title: `图片不能超过 ${Math.floor(maxFileSize / 1024 / 1024)} MB`,
      });
      return;
    }

    setSource(file);
    setScale(1.2);
    setDialogOpen(true);
  };

  const onSaveCrop = async () => {
    if (busy) return;
    setUploading(true);
    try {
      const canvas = editorRef.current?.getImageScaledToCanvas();
      if (!canvas) {
        toast.add({ type: 'error', title: '图片尚未准备好，请稍后重试' });
        return;
      }

      const blob = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob(resolve, 'image/jpeg', 0.9);
      });
      if (!blob) {
        toast.add({ type: 'error', title: '无法处理这张图片，请换一张试试' });
        return;
      }

      const croppedFile = new File([blob], 'avatar.jpg', {
        type: 'image/jpeg',
      });
      const avatarUrl = await onUpload(croppedFile);
      onChange?.(avatarUrl);
      toast.add({ type: 'success', title: '头像上传成功' });
      closeEditor();
    } catch (error) {
      if (onUploadError) {
        onUploadError(error);
      } else {
        toast.add({ type: 'error', title: '头像上传失败，请重试' });
      }
    } finally {
      setUploading(false);
    }
  };

  return (
    <>
      <div>
        <input
          ref={fileInputRef}
          type="file"
          accept={accept}
         
          onChange={onFileChange}
          disabled={busy}
        />
        <Button
          htmlType="button"
          theme="borderless" type="tertiary"
         
          aria-label="选择头像"
          disabled={busy}
          onClick={() => fileInputRef.current?.click()}
        >
          <span>
            <Avatar
              src={avatarSrc ?? undefined}
              alt=""
              shape="circle"
              style={{ width: 96, height: 96 }}
            >
              {fallbackText.slice(0, 2).toUpperCase()}
            </Avatar>
            <span
              className={`${undefined} ${uploading ? undefined : ''}`}
            >
              {uploading ? (
                <IconLoading spin />
              ) : (
                <IconEdit />
              )}
            </span>
          </span>
        </Button>
      </div>

      <Modal
        visible={dialogOpen}
        centered
        width={440}
        title="调整头像"
        maskClosable={!uploading}
        closable={!uploading}
        closeOnEsc={!uploading}
        onCancel={() => {
          if (!uploading) closeEditor();
        }}
        onOk={() => void onSaveCrop()}
        okText={uploading ? '上传中' : '裁剪并上传'}
        cancelText="取消"
        confirmLoading={uploading}
        okButtonProps={{ disabled: !source || uploading }}
        cancelButtonProps={{ disabled: uploading }}
      >
        <p>拖动图片调整位置，使用缩放滑块调整大小。</p>
        {source && (
          <div>
            <div>
              <AvatarEditor
                ref={editorRef}
                image={source}
                width={CROP_SIZE}
                height={CROP_SIZE}
                border={32}
                borderRadius={CROP_SIZE / 2}
                scale={scale}
                color={[0, 0, 0, 0.55]}
                showGrid
                onLoadFailure={() => {
                  toast.add({ type: 'error', title: '无法读取这张图片' });
                  closeEditor();
                }}
              />
            </div>
            <label>
              <span>缩放</span>
              <input
                type="range"
                min="1"
                max="3"
                step="0.01"
                value={scale}
                aria-label="头像缩放"
               
                onChange={(event) =>
                  setScale(Number(event.currentTarget.value))
                }
              />
            </label>
          </div>
        )}
      </Modal>
    </>
  );
}

const AvatarField = withField(AvatarControl);

export type FormAvatarProps = AvatarControlProps & {
  field: string;
  label?: ReactNode;
  fieldClassName?: string;
};

/** Semi field wrapper around the avatar uploader. */
export const FormAvatar = AvatarField as unknown as React.ComponentType<FormAvatarProps>;
