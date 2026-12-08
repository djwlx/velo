import type { ManagedFile } from '@velo/shared';
import { Card, Table } from '@douyinfe/semi-ui';
import type { ColumnProps } from '@douyinfe/semi-ui/lib/es/table';
import { IconFolder } from '@douyinfe/semi-icons';
import { Link, useLocation } from 'wouter';

import { withAuth } from '@/components/permission';
import { FileBreadcrumb } from './components/file-breadcrumb';

const roots: ManagedFile[] = [
  {
    id: 'local',
    name: '本地',
    path: '',
    source: 'local',
    isDirectory: true,
    size: 0,
    contentType: null,
    modifiedAt: null,
  },
  {
    id: '115',
    name: '115网盘',
    path: '0',
    source: '115',
    isDirectory: true,
    size: 0,
    contentType: null,
    modifiedAt: null,
  },
];

const columns: ColumnProps<ManagedFile>[] = [
  {
    key: 'name',
    dataIndex: 'name',
    title: '名称',
    render: (_value, item) => (
      <Link href={item.source === 'local' ? '/files/local' : '/files/115'}>
        <IconFolder />
        {item.name}
      </Link>
    ),
  },
];

function FileList() {
  const [, setLocation] = useLocation();

  return (
    <main>
      <Card>
        <FileBreadcrumb items={[{ cid: '/', name: '文件管理' }]} />
        <Table<ManagedFile>
          bordered={false}
          dataSource={roots}
          columns={columns}
          rowKey="id"
          pagination={false}
          onRow={(item) => ({
            onClick: (event) => {
              if (!item) return;
              const target = event.target as HTMLElement;
              if (target.closest('a, button')) return;
              setLocation(
                item.source === 'local' ? '/files/local' : '/files/115'
              );
            },
          })}
        />
      </Card>
    </main>
  );
}

export default withAuth(FileList);
