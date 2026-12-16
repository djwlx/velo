import Breadcrumb from '@douyinfe/semi-ui/lib/es/breadcrumb';
import Button from '@douyinfe/semi-ui/lib/es/button';
import { IconRefresh } from '@douyinfe/semi-icons';
import type { FileListPathEntry } from '@/apps/115-files/hooks/useFileList';

import styles from './index.module.scss';

export interface FileBreadcrumbProps {
  items: FileListPathEntry[];
  onNavigate?: (entry: FileListPathEntry, index: number) => void;
  onRefresh?: () => void;
  loading?: boolean;
}

export function FileBreadcrumb({
  items,
  onNavigate,
  onRefresh,
  loading = false,
}: FileBreadcrumbProps) {
  return (
    <div className={styles.bar}>
      <Breadcrumb compact={false} autoCollapse={false} aria-label="文件路径">
        {items.map((entry, index) => (
          <Breadcrumb.Item
            key={entry.cid}
            onClick={() => onNavigate?.(entry, index)}
          >
            {entry.name}
          </Breadcrumb.Item>
        ))}
      </Breadcrumb>
      {onRefresh ? (
        <Button
          icon={<IconRefresh />}
          onClick={onRefresh}
          disabled={loading}
          type="tertiary"
        >
          刷新
        </Button>
      ) : null}
    </div>
  );
}
