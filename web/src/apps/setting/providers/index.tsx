import { useEffect, useRef, useState } from 'react';
import { withAuth } from '@/components/permission';
import { Card, CardGroup } from '@douyinfe/semi-ui';
import { useRequestQuery } from '@/hooks/useRequestQuery';
import { getAiStatus } from '@/services/ai';
import { getAstrBotStatus } from '@/services/astrbot';
import { getCloudflareImageStatus } from '@/services/cloudflare-image';
import { getMailStatus } from '@/services/mail';
import {
  getMangaProviders,
  testMangaProvider,
  type MangaProviderKey,
  type MangaProviderSummary,
} from '@/services/manga';
import { get115AccountStatus } from '@/services/pan115';
import { ProviderItem, type ProviderStatus } from './components/provider-item';
import { ConfigModal115 } from './components/115-config-modal';
import { AiConfigModal } from './components/ai-config-modal';
import { AstrBotConfigModal } from './components/astrbot-config-modal';
import { CloudflareImageConfigModal } from './components/cloudflare-image-config-modal';
import { EhentaiConfigModal } from './components/ehentai-config-modal';
import { EmailConfigModal } from './components/email-config-modal';
import { JmcomicConfigModal } from './components/jmcomic-config-modal';
import { PicacgConfigModal } from './components/picacg-config-modal';
import { loadMailConfig } from './mail-config';

const FALLBACK_MANGA_PROVIDERS: MangaProviderSummary[] = [
  {
    key: 'picacg',
    name: 'PicACG',
    configured: false,
    requiresAuth: true,
    identifier: '',
    detail: '检查中',
  },
  {
    key: 'ehentai',
    name: 'E-Hentai',
    configured: false,
    requiresAuth: false,
    identifier: '',
    detail: '检查中',
  },
  {
    key: 'jmcomic',
    name: '禁漫天堂',
    configured: false,
    requiresAuth: false,
    identifier: '',
    detail: '检查中',
  },
];

function Providers() {
  const { data: statusData, refetch } = useRequestQuery(get115AccountStatus);
  const { data: mailData, refetch: refetchMail } =
    useRequestQuery(loadMailConfig);
  const { data: mailStatusData, refetch: refetchMailStatus } =
    useRequestQuery(getMailStatus);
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
  const { data: mangaProvidersData, refetch: refetchMangaProviders } =
    useRequestQuery(getMangaProviders);
  const [mangaStatuses, setMangaStatuses] = useState<
    Partial<Record<MangaProviderKey, ProviderStatus>>
  >({});
  const mangaTestedRef = useRef(false);
  const [configOpen, setConfigOpen] = useState(false);
  const [picacgConfigOpen, setPicacgConfigOpen] = useState(false);
  const [ehentaiConfigOpen, setEhentaiConfigOpen] = useState(false);
  const [jmcomicConfigOpen, setJmcomicConfigOpen] = useState(false);
  const [emailConfigOpen, setEmailConfigOpen] = useState(false);
  const [astrbotConfigOpen, setAstrbotConfigOpen] = useState(false);
  const [cloudflareImageConfigOpen, setCloudflareImageConfigOpen] =
    useState(false);
  const [aiConfigOpen, setAiConfigOpen] = useState(false);
  const profile115 = statusData?.data.profile;
  const provider115Info = !statusData
    ? '检查中'
    : statusData.data.bound
      ? profile115?.userName?.trim() || '已绑定'
      : '未配置';
  const mailFrom = mailData?.data.values.mailFrom?.trim();
  const emailInfo = mailData ? mailFrom || '未配置' : '检查中';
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
        : aiStatus.model || aiStatus.baseUrl;
  const status115: ProviderStatus = !statusData
    ? 'loading'
    : !statusData.data.bound
      ? 'idle'
      : statusData.data.profileAvailable === false
        ? 'error'
        : 'success';
  const mailStatus = mailStatusData?.data;
  const emailStatus: ProviderStatus = !mailStatus
    ? 'loading'
    : !mailStatus.configured
      ? 'idle'
      : mailStatus.connected
        ? 'success'
        : 'error';
  const astrbotProviderStatus: ProviderStatus = astrbotError
    ? 'error'
    : !astrbotStatus || astrbotLoading
      ? 'loading'
      : !astrbotStatus.configured
        ? 'idle'
        : astrbotStatus.connected
          ? 'success'
          : 'error';
  const cloudflareProviderStatus: ProviderStatus = cloudflareImageError
    ? 'error'
    : !cloudflareImageStatus || cloudflareImageLoading
      ? 'loading'
      : !cloudflareImageStatus.configured
        ? 'idle'
        : cloudflareImageStatus.connected
          ? 'success'
          : 'error';
  const aiProviderStatus: ProviderStatus = aiError
    ? 'error'
    : !aiStatus || aiLoading
      ? 'loading'
      : !aiStatus.configured
        ? 'idle'
        : aiStatus.connected
          ? 'success'
          : 'error';

  useEffect(() => {
    const providers = mangaProvidersData?.data.providers;
    if (!providers?.length || mangaTestedRef.current) return;
    mangaTestedRef.current = true;
    for (const provider of providers) {
      if (!provider.configured) {
        setMangaStatuses((current) => ({ ...current, [provider.key]: 'idle' }));
        continue;
      }
      setMangaStatuses((current) => ({
        ...current,
        [provider.key]: 'loading',
      }));
      testMangaProvider(provider.key)
        .then((result) => {
          setMangaStatuses((current) => ({
            ...current,
            [provider.key]: result.data.available ? 'success' : 'error',
          }));
          if (
            (provider.key === 'picacg' || provider.key === 'jmcomic') &&
            result.data.available
          ) {
            void refetchMangaProviders();
          }
        })
        .catch(() => {
          setMangaStatuses((current) => ({
            ...current,
            [provider.key]: 'error',
          }));
        });
    }
  }, [mangaProvidersData, refetchMangaProviders]);

  const handleMangaSaved = () => {
    mangaTestedRef.current = false;
    setMangaStatuses({});
    void refetchMangaProviders();
  };

  return (
    <Card bordered={false} title="提供商">
      <CardGroup spacing={16}>
        <ProviderItem
          name="115云盘"
          avatar={profile115?.avatarUrl}
          info={provider115Info}
          status={status115}
          onConfigClick={() => setConfigOpen(true)}
        />
        <ProviderItem
          name="邮件服务"
          info={emailInfo}
          status={emailStatus}
          onConfigClick={() => setEmailConfigOpen(true)}
        />
        <ProviderItem
          name="AstrBot"
          info={astrbotInfo}
          status={astrbotProviderStatus}
          onConfigClick={() => setAstrbotConfigOpen(true)}
        />
        <ProviderItem
          name="Cloudflare Image"
          info={cloudflareImageInfo}
          status={cloudflareProviderStatus}
          onConfigClick={() => setCloudflareImageConfigOpen(true)}
        />
        <ProviderItem
          name="AI 管理"
          info={aiInfo}
          status={aiProviderStatus}
          onConfigClick={() => setAiConfigOpen(true)}
        />
        {(mangaProvidersData?.data.providers ?? FALLBACK_MANGA_PROVIDERS).map(
          (provider: MangaProviderSummary) => (
            <ProviderItem
              key={provider.key}
              name={provider.name}
              avatar={provider.avatarUrl}
              info={
                provider.configured
                  ? provider.username || provider.identifier
                  : provider.detail
              }
              status={mangaStatuses[provider.key] ?? 'loading'}
              onConfigClick={() => {
                if (provider.key === 'picacg') setPicacgConfigOpen(true);
                else if (provider.key === 'ehentai') setEhentaiConfigOpen(true);
                else setJmcomicConfigOpen(true);
              }}
            />
          )
        )}
      </CardGroup>
      <ConfigModal115
        open={configOpen}
        onOpenChange={setConfigOpen}
        onSaved={() => void refetch()}
      />
      <EmailConfigModal
        open={emailConfigOpen}
        onOpenChange={setEmailConfigOpen}
        onSaved={() => {
          void refetchMail();
          void refetchMailStatus();
        }}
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
      <PicacgConfigModal
        open={picacgConfigOpen}
        onOpenChange={setPicacgConfigOpen}
        onSaved={handleMangaSaved}
      />
      <EhentaiConfigModal
        open={ehentaiConfigOpen}
        onOpenChange={setEhentaiConfigOpen}
        onSaved={handleMangaSaved}
      />
      <JmcomicConfigModal
        open={jmcomicConfigOpen}
        onOpenChange={setJmcomicConfigOpen}
        onSaved={handleMangaSaved}
      />
    </Card>
  );
}

export default withAuth(Providers, { permission: 'admin' });
