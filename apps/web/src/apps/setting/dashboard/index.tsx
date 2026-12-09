import { IconRefresh } from '@douyinfe/semi-icons';
import { Button, Card, Descriptions, Skeleton } from '@douyinfe/semi-ui';
import type { Data } from '@douyinfe/semi-ui/lib/es/descriptions';

import { withAuth } from '@/components/permission';
import { useRequestQuery } from '@/hooks/useRequestQuery';
import { getAdminDashboardStats } from '@/services/dashboard';

type DailyAccess = Array<{ date: string; count: number }>;

function StatsCard({
  title,
  description,
  total,
  cachedCount,
  cachedUnit,
  daily,
}: {
  title: string;
  description: string;
  total?: number;
  cachedCount?: number;
  cachedUnit: string;
  daily: DailyAccess;
}) {
  const rows: Data[] = [
    {
      key: '最近 7 天访问量',
      value: total === undefined ? '-' : `${total.toLocaleString()} 次`,
    },
    {
      key: '已缓存数量',
      value:
        cachedCount === undefined
          ? '-'
          : `${cachedCount.toLocaleString()} ${cachedUnit}`,
    },
    ...daily.map(({ date, count }) => ({
      key: date,
      value: `${count.toLocaleString()} 次`,
    })),
  ];

  return (
    <Card>
      
      {total === undefined ? (
        <Skeleton.Title />
      ) : (
        <Descriptions align="justify" column={1} data={rows} />
      )}
    </Card>
  );
}

function AdminDashboardPage() {
  const { data, loading, error, refetch } = useRequestQuery(
    getAdminDashboardStats
  );
  const stats = data?.data;

  return (
    <main>
      <Card title="管理仪表盘" headerExtraContent={ <Button
          theme="outline"
          type="tertiary"
          icon={<IconRefresh spin={loading} />}
          disabled={loading}
          onClick={() => void refetch()}
        >
          刷新
        </Button>}>
         <StatsCard
          title="随机图片"
          description="最近 7 天的访问量与缓存情况"
          total={stats?.randomPicAccessLast7Days}
          cachedCount={stats?.cachedRandomPicCount}
          cachedUnit="张"
          daily={stats?.dailyRandomPicAccess ?? []}
        />
        <StatsCard
          title="随机视频"
          description="最近 7 天的访问量与缓存情况"
          total={stats?.randomVideoAccessLast7Days}
          cachedCount={stats?.cachedRandomVideoCount}
          cachedUnit="个"
          daily={stats?.dailyRandomVideoAccess ?? []}
        /></Card>
        
       
    

      

    
    </main>
  );
}

export default withAuth(AdminDashboardPage, { permission: 'admin' });
