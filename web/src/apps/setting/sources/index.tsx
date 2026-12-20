import { useState } from 'react';
import { IconRefresh } from '@douyinfe/semi-icons';
import { Button, Card, Descriptions, Modal, Space } from '@douyinfe/semi-ui';

import { withAuth } from '@/components/permission';
import { useRequestQuery } from '@/hooks/useRequestQuery';
import { toast } from '@/lib/toast';
import type { PicProviderRow } from '@/services/integration';
import { clearPics, clearVideos, get115CacheStats } from '@/services/pan115';

import { AutoUpdateCard } from './components/auto-update-card';
import { CacheCleanupCard } from './components/cache-cleanup-card';
import { CacheCleanupModal } from './components/cache-cleanup-modal';
import { ProviderCacheDialog } from './components/provider-cache-dialog';
import { ProviderTable } from './components/provider-table';
import { ProviderTagDialog } from './components/provider-tag-dialog';
import { usePicAutoUpdate } from './hooks/usePicAutoUpdate';
import { usePicCacheStats } from './hooks/usePicCacheStats';
import { usePicProviders } from './hooks/usePicProviders';
import styles from './index.module.scss';

type ClearTarget = 'pic' | 'video';

const CLEAR_LABELS: Record<ClearTarget, string> = {
  pic: '缓存图片',
  video: '缓存视频',
};

function AdminSourcesPage() {
  const { data, refetch } = useRequestQuery(get115CacheStats);
  const stats = data?.data;
  const [clearTarget, setClearTarget] = useState<ClearTarget>('pic');
  const [clearOpen, setClearOpen] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [cacheTarget, setCacheTarget] = useState<PicProviderRow | null>(null);
  const [cacheDialogKey, setCacheDialogKey] = useState(0);
  const [tagTarget, setTagTarget] = useState<PicProviderRow | null>(null);
  const [cleanupProvider, setCleanupProvider] = useState<PicProviderRow | null>(
    null
  );
  const [togglingAutoUpdate, setTogglingAutoUpdate] = useState(false);
  const [togglingMailNotify, setTogglingMailNotify] = useState(false);
  const [togglingMessageNotify, setTogglingMessageNotify] = useState(false);
  const [startingAutoUpdate, setStartingAutoUpdate] = useState(false);
  const [togglingAutoProvider, setTogglingAutoProvider] = useState<
    string | null
  >(null);

  const {
    providers,
    providersLoading,
    togglingProvider,
    refreshProviders,
    toggleProvider,
  } = usePicProviders();
  const { cacheStats, refreshCacheStats, updateProviderJob } =
    usePicCacheStats();
  const {
    status: autoUpdateStatus,
    updateConfig: updateAutoUpdateConfig,
    runNow: runAutoUpdateNow,
  } = usePicAutoUpdate();

  const openClear = (target: ClearTarget) => {
    setClearTarget(target);
    setClearOpen(true);
  };

  const handleClear = async () => {
    if (clearing) return;

    setClearing(true);
    try {
      await (clearTarget === 'pic' ? clearPics() : clearVideos());
      toast.add({
        type: 'success',
        title: `已清空${CLEAR_LABELS[clearTarget]}`,
      });
      setClearOpen(false);
      await refetch();
    } catch {
      // 请求层已经提示错误，保持对话框打开以便重试。
    } finally {
      setClearing(false);
    }
  };

  const previewProvider = (provider: PicProviderRow) => {
    const url = `/api/integration/pic/random?provider=${encodeURIComponent(provider.provider)}&mode=image`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const openCacheModal = (provider: PicProviderRow) => {
    setCacheTarget(provider);
    setCacheDialogKey((value) => value + 1);
  };

  const handleToggleAutoUpdate = async (enabled: boolean) => {
    if (togglingAutoUpdate) return;
    setTogglingAutoUpdate(true);
    try {
      await updateAutoUpdateConfig({ enabled });
      toast.add({
        type: 'success',
        title: enabled ? '已开启自动更新' : '已关闭自动更新',
      });
    } catch {
      // 请求层已经提示错误。
    } finally {
      setTogglingAutoUpdate(false);
    }
  };

  const handleToggleMailNotify = async (enabled: boolean) => {
    if (togglingMailNotify) return;
    setTogglingMailNotify(true);
    try {
      await updateAutoUpdateConfig({ mailNotify: enabled });
      toast.add({
        type: 'success',
        title: enabled ? '已开启自动更新邮件通知' : '已关闭自动更新邮件通知',
      });
    } catch {
      // 请求层已经提示错误。
    } finally {
      setTogglingMailNotify(false);
    }
  };

  const handleToggleMessageNotify = async (enabled: boolean) => {
    if (togglingMessageNotify) return;
    setTogglingMessageNotify(true);
    try {
      await updateAutoUpdateConfig({ messageNotify: enabled });
      toast.add({
        type: 'success',
        title: enabled ? '已开启自动更新消息通知' : '已关闭自动更新消息通知',
      });
    } catch {
      // 请求层已经提示错误。
    } finally {
      setTogglingMessageNotify(false);
    }
  };

  const handleRunAutoUpdate = async () => {
    if (startingAutoUpdate) return;
    setStartingAutoUpdate(true);
    try {
      await runAutoUpdateNow();
      toast.add({ type: 'success', title: '已开始执行自动更新' });
    } catch {
      // 请求层已经提示错误。
    } finally {
      setStartingAutoUpdate(false);
    }
  };

  const handleToggleAutoUpdateProvider = async (
    provider: PicProviderRow,
    enabled: boolean
  ) => {
    if (togglingAutoProvider) return;
    const next = new Set(autoUpdateStatus?.providers ?? []);
    if (enabled) next.add(provider.provider);
    else next.delete(provider.provider);
    setTogglingAutoProvider(provider.provider);
    try {
      await updateAutoUpdateConfig({ providers: [...next] });
      toast.add({
        type: 'success',
        title: enabled
          ? `已开启 ${provider.providerName} 自动更新`
          : `已关闭 ${provider.providerName} 自动更新`,
      });
    } catch {
      // 请求层已经提示错误。
    } finally {
      setTogglingAutoProvider(null);
    }
  };

  const sourceStats = [
    { key: '缓存图片数量', value: stats?.cachedRandomPicCount ?? '-' },
    { key: '缓存视频数量', value: stats?.cachedRandomVideoCount ?? '-' },
  ];

  const clearLabel = CLEAR_LABELS[clearTarget];
  const totalCached = Object.values(cacheStats).reduce(
    (sum, item) => sum + item.cachedCount,
    0
  );

  return (
    <>
      <Card bordered={false} title="图源管理">
        <Descriptions data={sourceStats} />
        <Space className={styles.actions}>
          <Button type="danger" onClick={() => openClear('pic')}>
            清空缓存图片
          </Button>
          <Button type="danger" onClick={() => openClear('video')}>
            清空缓存视频
          </Button>
        </Space>

        <Modal
          visible={clearOpen}
          title={`清空${clearLabel}`}
          centered
          okText="清空"
          cancelText="取消"
          confirmLoading={clearing}
          okButtonProps={{ type: 'danger' }}
          onCancel={() => setClearOpen(false)}
          onOk={() => void handleClear()}
        >
          确定要清空全部{clearLabel}
          吗？清空后随机页面将取不到内容，直到重新缓存文件列表。
        </Modal>
      </Card>

      <div className={styles.autoUpdateCard}>
        <AutoUpdateCard
          status={autoUpdateStatus}
          toggling={togglingAutoUpdate}
          togglingMailNotify={togglingMailNotify}
          togglingMessageNotify={togglingMessageNotify}
          starting={startingAutoUpdate}
          onToggleEnabled={(enabled) => void handleToggleAutoUpdate(enabled)}
          onToggleMailNotify={(enabled) => void handleToggleMailNotify(enabled)}
          onToggleMessageNotify={(enabled) =>
            void handleToggleMessageNotify(enabled)
          }
          onRunNow={() => void handleRunAutoUpdate()}
        />
      </div>

      <div className={styles.cacheCleanupCard}>
        <CacheCleanupCard
          totalCached={totalCached}
          onCleaned={refreshCacheStats}
        />
      </div>

      <Card
        bordered={false}
        title="图片提供方"
        className={styles.providersCard}
        headerExtraContent={
          <Button
            theme="borderless"
            type="tertiary"
            icon={<IconRefresh spin={providersLoading} />}
            aria-label="刷新图片提供方状态"
            onClick={() => {
              if (!providersLoading) {
                void refreshProviders();
                refreshCacheStats();
              }
            }}
          />
        }
      >
        <ProviderTable
          providers={providers}
          loading={providersLoading}
          cacheStats={cacheStats}
          togglingProvider={togglingProvider}
          autoUpdateProviders={autoUpdateStatus?.providers ?? []}
          togglingAutoUpdateProvider={togglingAutoProvider}
          onToggle={(provider, enabled) =>
            void toggleProvider(provider, enabled)
          }
          onToggleAutoUpdate={(provider, enabled) =>
            void handleToggleAutoUpdateProvider(provider, enabled)
          }
          onPreview={previewProvider}
          onCache={openCacheModal}
          onTag={setTagTarget}
          onCleanup={setCleanupProvider}
        />
      </Card>

      {cleanupProvider ? (
        <CacheCleanupModal
          key={cleanupProvider.provider}
          provider={cleanupProvider}
          onClose={() => setCleanupProvider(null)}
          onCleaned={refreshCacheStats}
        />
      ) : null}

      {cacheTarget ? (
        <ProviderCacheDialog
          key={`${cacheTarget.provider}-${cacheDialogKey}`}
          provider={cacheTarget}
          stats={cacheStats[cacheTarget.provider]}
          onClose={() => setCacheTarget(null)}
          onStarted={updateProviderJob}
        />
      ) : null}

      {tagTarget ? (
        <ProviderTagDialog
          key={tagTarget.provider}
          provider={tagTarget}
          onClose={() => {
            setTagTarget(null);
            refreshCacheStats();
          }}
        />
      ) : null}
    </>
  );
}

export default withAuth(AdminSourcesPage, { permission: 'admin' });
