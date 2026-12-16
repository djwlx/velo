import type { ReactNode } from 'react';
import {
  IconArchive,
  IconCode,
  IconFile,
  IconFolder,
  IconImage,
  IconMusic,
  IconVideo,
} from '@douyinfe/semi-icons';

import Typography from '@douyinfe/semi-ui/lib/es/typography';
import { isVideoFileName } from '@/utils/video';
import clsx from 'clsx';

import styles from './index.module.scss';

const IMAGE_EXTENSIONS = new Set([
  'jpg',
  'jpeg',
  'png',
  'gif',
  'webp',
  'bmp',
  'svg',
  'avif',
  'heic',
  'ico',
  'tiff',
]);

const AUDIO_EXTENSIONS = new Set([
  'mp3',
  'flac',
  'wav',
  'aac',
  'ogg',
  'm4a',
  'wma',
  'ape',
  'opus',
]);

const ARCHIVE_EXTENSIONS = new Set([
  'zip',
  'rar',
  '7z',
  'tar',
  'gz',
  'bz2',
  'xz',
  'iso',
  'tgz',
]);

const CODE_EXTENSIONS = new Set([
  'js',
  'ts',
  'jsx',
  'tsx',
  'json',
  'html',
  'css',
  'scss',
  'less',
  'py',
  'java',
  'go',
  'rs',
  'c',
  'cpp',
  'h',
  'sh',
  'yml',
  'yaml',
  'xml',
  'vue',
  'svelte',
]);

const SPREADSHEET_EXTENSIONS = new Set(['xls', 'xlsx', 'csv', 'numbers']);
const PRESENTATION_EXTENSIONS = new Set(['ppt', 'pptx', 'key']);
const DOCUMENT_EXTENSIONS = new Set([
  'pdf',
  'doc',
  'docx',
  'txt',
  'md',
  'rtf',
  'pages',
]);

const PREVIEW_EXTENSIONS = new Set([
  ...IMAGE_EXTENSIONS,
  ...AUDIO_EXTENSIONS,
  'pdf',
]);

const getExtension = (name: string) =>
  name.split('.').pop()?.toLowerCase() ?? '';

export const isPreviewableFileName = (name: string): boolean =>
  isVideoFileName(name) || PREVIEW_EXTENSIONS.has(getExtension(name));

function getFileIcon(name: string, className?: string): ReactNode {
  const extension = getExtension(name);
  const props = { className };

  if (IMAGE_EXTENSIONS.has(extension)) return <IconImage {...props} />;
  if (isVideoFileName(name)) return <IconVideo {...props} />;
  if (AUDIO_EXTENSIONS.has(extension)) return <IconMusic {...props} />;
  if (ARCHIVE_EXTENSIONS.has(extension)) return <IconArchive {...props} />;
  if (CODE_EXTENSIONS.has(extension)) return <IconCode {...props} />;
  if (SPREADSHEET_EXTENSIONS.has(extension)) return <IconFile {...props} />;
  if (PRESENTATION_EXTENSIONS.has(extension)) return <IconFile {...props} />;
  if (DOCUMENT_EXTENSIONS.has(extension)) return <IconFile {...props} />;

  return <IconFile {...props} />;
}

export interface FileNameProps {
  name: string;
  isDirectory?: boolean;
  onActivate?: () => void;
  className?: string;
  iconClassName?: string;
}

export function FileName({
  name,
  isDirectory = false,
  onActivate,
  className,
  iconClassName,
}: FileNameProps) {
  const iconClassNameValue = clsx(iconClassName);
  const icon = isDirectory ? (
    <IconFolder className={iconClassNameValue} />
  ) : (
    getFileIcon(name, iconClassNameValue)
  );

  return (
    <Typography.Text
      link={
        onActivate
          ? {
              href: '#',
              onClick: (event) => {
                event.preventDefault();
                onActivate();
              },
            }
          : false
      }
      icon={icon}
      ellipsis={{ rows: 2, showTooltip: true }}
      className={clsx(styles.name, className)}
    >
      {name}
    </Typography.Text>
  );
}
