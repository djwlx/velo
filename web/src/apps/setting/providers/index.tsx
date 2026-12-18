import { useState } from 'react';
import { withAuth } from '@/components/permission';
import { Card, CardGroup } from '@douyinfe/semi-ui';
import { useRequestQuery } from '@/hooks/useRequestQuery';
import { get115AccountStatus } from '@/services/pan115';
import { ProviderItem } from './components/provider-item';
import { ConfigModal115 } from './components/115-config-modal';
import { EmailConfigModal } from './components/email-config-modal';
import { loadMailConfig } from './mail-config';

function Providers() {
  const { data: statusData, refetch } = useRequestQuery(
    get115AccountStatus
  );
  const { data: mailData, refetch: refetchMail } = useRequestQuery(loadMailConfig);
  const [configOpen, setConfigOpen] = useState(false);
  const [emailConfigOpen, setEmailConfigOpen] = useState(false);

  return (
    <Card bordered={false} title="提供商">
      <CardGroup spacing={16}>
        <ProviderItem
          name="115云盘"
          avatar={statusData?.data.profile?.avatarUrl as string}
          info={statusData?.data.profile?.userName as string}
          onConfigClick={() => setConfigOpen(true)}
        />
        <ProviderItem
          name="邮件服务"
          info={mailData?.data.values.mailFrom || '未配置'}
          onConfigClick={() => setEmailConfigOpen(true)}
        />
      </CardGroup>
      <ConfigModal115
        open={configOpen}
        onOpenChange={setConfigOpen}
        onSaved={() => void refetch()}
      />
      <EmailConfigModal
        open={emailConfigOpen}
        onOpenChange={setEmailConfigOpen}
        onSaved={() => void refetchMail()}
      />
    </Card>
  );
}

export default withAuth(Providers, { permission: 'admin' });
