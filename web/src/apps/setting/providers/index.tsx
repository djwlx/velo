import { useState } from 'react';
import { withAuth } from '@/components/permission';
import { Card, CardGroup } from '@douyinfe/semi-ui';
import { useRequestQuery } from '@/hooks/useRequestQuery';
import { getAiStatus } from '@/services/ai';
import { getAstrBotStatus } from '@/services/astrbot';
import { getCloudflareImageStatus } from '@/services/cloudflare-image';
import { get115AccountStatus } from '@/services/pan115';
import { ProviderItem } from './components/provider-item';
import { ConfigModal115 } from './components/115-config-modal';
import { AiConfigModal } from './components/ai-config-modal';
import { AstrBotConfigModal } from './components/astrbot-config-modal';
import { CloudflareImageConfigModal } from './components/cloudflare-image-config-modal';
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
    data: cloudflareImageData,
    loading: cloudflareImageLoading,
    error: cloudflareImageError,
    refetch: refetchCloudflareImage,
  } = useRequestQuery(getCloudflareImageStatus);
  const {
    data: aiData,
    loading: aiLoading,
    error: aiError,
    refetch: refetchAi,
  } = useRequestQuery(getAiStatus);
  const [configOpen, setConfigOpen] = useState(false);
  const [emailConfigOpen, setEmailConfigOpen] = useState(false);
  const [astrbotConfigOpen, setAstrbotConfigOpen] = useState(false);
  const [cloudflareImageConfigOpen, setCloudflareImageConfigOpen] =
    useState(false);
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
  const cloudflareImageStatus = cloudflareImageData?.data;
  const cloudflareImageInfo = cloudflareImageError
    ? '连接失败'
    : cloudflareImageLoading || !cloudflareImageStatus
      ? '检查中'
      : !cloudflareImageStatus.configured
        ? '未配置'
        : cloudflareImageStatus.connected
          ? cloudflareImageStatus.baseUrl
          : `${cloudflareImageStatus.baseUrl}（连接失败）`;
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
          name="Cloudflare Image"
          info={cloudflareImageInfo}
          onConfigClick={() => setCloudflareImageConfigOpen(true)}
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
      <CloudflareImageConfigModal
        open={cloudflareImageConfigOpen}
        onOpenChange={setCloudflareImageConfigOpen}
        onSaved={() => void refetchCloudflareImage()}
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
