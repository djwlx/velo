import { Card, Descriptions } from '@douyinfe/semi-ui';

import { withAuth } from '@/components/permission';
import { useRequestQuery } from '@/hooks/useRequestQuery';
import { getAdminDashboardStats } from '@/services/dashboard';

function AdminDashboardPage() {
  const { data } = useRequestQuery(getAdminDashboardStats);
  const stats = data?.data;

  const dashboard = [
    { key: '缓存图片数量', value: stats?.cachedRandomPicCount ?? '-' },
    { key: '缓存视频数量', value: stats?.cachedRandomVideoCount ?? '-' },
  ];

  return (
    <Card bordered={false} title="仪表盘">
      <Descriptions data={dashboard} />
    </Card>
  );
}

export default withAuth(AdminDashboardPage, { permission: 'admin' });
