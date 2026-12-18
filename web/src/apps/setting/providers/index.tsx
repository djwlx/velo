import { useState } from 'react';
import { withAuth } from '@/components/permission';
import { Card, CardGroup } from '@douyinfe/semi-ui';
import { useRequestQuery } from '@/hooks/useRequestQuery';
import { getAiStatus } from '@/services/ai';
import { getAstrBotStatus } from '@/services/astrbot';
import { get115AccountStatus } from '@/services/pan115';
import { ProviderItem } from './components/provider-item';
import { ConfigModal115 } from './components/115-config-modal';
import { AiConfigModal } from './components/ai-config-modal';
import { AstrBotConfigModal } from './components/astrbot-config-modal';
import { EmailConfigModal } from './components/email-config-modal';
import { loadMailConfig } from './mail-config';

function Providers() {
  const { data: statusData, refetch } = useRequestQuery(get115AccountStatus);
  const { data: mailData, refetch: refetchMail } =
    useRequestQuery(loadMailConfig);
  const {
    data: astrbotData,
    loading: astrbotLoading,
    error: astrbotError,
    refetch: refetchAstrBot,
  } = useRequestQuery(getAstrBotStatus);
  const {
    data: aiData,
    loading: aiLoading,
    error: aiError,
    refetch: refetchAi,
  } = useRequestQuery(getAiStatus);
  const [configOpen, setConfigOpen] = useState(false);
  const [emailConfigOpen, setEmailConfigOpen] = useState(false);
  const [astrbotConfigOpen, setAstrbotConfigOpen] = useState(false);
  const [aiConfigOpen, setAiConfigOpen] = useState(false);
  const astrbotStatus = astrbotData?.data;
  const astrbotInfo = astrbotError
    ? '连接失败'
    : astrbotLoading || !astrbotStatus
      ? '检查中'
      : !astrbotStatus.configured
        ? '未配置'
        : astrbotStatus.connected
          ? astrbotStatus.baseUrl
          : `${astrbotStatus.baseUrl}（连接失败）`;
  const aiStatus = aiData?.data;
  const aiInfo = aiError
    ? '连接失败'
    : aiLoading || !aiStatus
      ? '检查中'
      : !aiStatus.configured
        ? '未配置'
        : aiStatus.model;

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
        <ProviderItem
          name="AstrBot"
          info={astrbotInfo}
          onConfigClick={() => setAstrbotConfigOpen(true)}
        />
        <ProviderItem
          name="AI 管理"
          info={aiInfo}
          onConfigClick={() => setAiConfigOpen(true)}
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
      <AstrBotConfigModal
        open={astrbotConfigOpen}
        onOpenChange={setAstrbotConfigOpen}
        onSaved={() => void refetchAstrBot()}
      />
      <AiConfigModal
        open={aiConfigOpen}
        onOpenChange={setAiConfigOpen}
        onSaved={() => void refetchAi()}
      />
    </Card>
  );
}

export default withAuth(Providers, { permission: 'admin' });
