import { withAuth } from '@/components/permission';
import { Card, CardGroup } from '@douyinfe/semi-ui';
import { useRequestQuery } from '@/hooks/useRequestQuery';
import { get115AccountStatus } from '@/services/pan115';
import { ProviderItem } from './components/provider-item';
import { ConfigModal115 } from './components/115-config-modal';

function Providers() {
  const { data: statusData, loading } = useRequestQuery(get115AccountStatus);

  return (
    <Card bordered={false} title="提供商">
      <CardGroup spacing={16}>
        <ProviderItem
          name="115云盘"
          loading={loading}
          avatar={statusData?.data.profile?.avatarUrl as string}
          info={statusData?.data.profile?.userName as string}
        />
      </CardGroup>
      <ConfigModal115 />
    </Card>
  );
}

export default withAuth(Providers, { permission: 'admin' });
