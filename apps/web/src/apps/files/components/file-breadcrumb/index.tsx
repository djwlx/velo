import { Breadcrumb, Button } from '@douyinfe/semi-ui';
import { IconRefresh } from '@douyinfe/semi-icons';
import type { FileListPathEntry } from '@/apps/files/useFileList';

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
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 16,
        padding: '12px 16px',
        borderBottom: '1px solid var(--semi-color-border)',
      }}
    >
      <Breadcrumb aria-label="文件路径" showTooltip>
        {items.map((entry, index) => (
          <Breadcrumb.Item
            key={`${entry.cid}-${index}`}
            active={index === items.length - 1}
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
          loading={loading}
          type="tertiary"
        >
          刷新
        </Button>
      ) : null}
    </div>
  );
}
