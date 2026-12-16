import { useState } from 'react';
import { withAuth } from '@/components/permission';
import Card from '@douyinfe/semi-ui/lib/es/card';
import CardGroup from '@douyinfe/semi-ui/lib/es/card/cardGroup';
import { useRequestQuery } from '@/hooks/useRequestQuery';
import { get115AccountStatus } from '@/services/pan115';
import { ProviderItem } from './components/provider-item';
import { ConfigModal115 } from './components/115-config-modal';

function Providers() {
  const { data: statusData, refetch } = useRequestQuery(
    get115AccountStatus
  );
  const [configOpen, setConfigOpen] = useState(false);

  return (
    <Card bordered={false} title="提供商">
      <CardGroup spacing={16}>
        <ProviderItem
          name="115云盘"
          avatar={statusData?.data.profile?.avatarUrl as string}
          info={statusData?.data.profile?.userName as string}
          onConfigClick={() => setConfigOpen(true)}
        />
      </CardGroup>
      <ConfigModal115
        open={configOpen}
        onOpenChange={setConfigOpen}
        onSaved={() => void refetch()}
      />
    </Card>
  );
}

export default withAuth(Providers, { permission: 'admin' });
