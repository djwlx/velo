import { useState } from 'react';
import { IconRefresh } from '@douyinfe/semi-icons';
import {
  Button,
  Card,
  Col,
  Row,
  TabPane,
  Tabs,
  Typography,
} from '@douyinfe/semi-ui';

import { withAuth } from '@/components/permission';
import { toast } from '@/lib/toast';
import type { PicProviderRow } from '@/services/integration';

import { AutoUpdatePanel } from './components/auto-update-panel';
import { CacheCleanupModal } from './components/cache-cleanup-modal';
import { CachePanel } from './components/cache-panel';
import { ProviderCacheDialog } from './components/provider-cache-dialog';
import { ProviderTable } from './components/provider-table';
import { ProviderTagDialog } from './components/provider-tag-dialog';
import { StatCard } from './components/stat-card';
import { usePicAutoUpdate } from './hooks/usePicAutoUpdate';
import { usePicCacheStats } from './hooks/usePicCacheStats';
import { usePicProviders } from './hooks/usePicProviders';
import styles from './index.module.scss';
import { Stack } from '@/components/stack';

type SourceTab = 'providers' | 'cache' | 'auto-update';

function AdminSourcesPage() {
  const [activeTab, setActiveTab] = useState<SourceTab>('providers');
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

  const totalCached = Object.values(cacheStats).reduce(
    (sum, item) => sum + item.cachedCount,
    0
  );
  const availableCount = providers.filter(
    (provider) => provider.available === true
  ).length;
  const enabledCount = providers.filter((provider) => provider.enabled).length;

  return (
    <>
      <Card bordered={false} title="图源管理">
        <Tabs
          type="line"
          activeKey={activeTab}
          onChange={(key) => setActiveTab(key as SourceTab)}
        >
          <TabPane itemKey="providers" tab="图片提供方">
            <Stack spacing={16}>
              <Row gutter={[16, 16]}>
                <Col xs={24} sm={8}>
                  <StatCard
                    label="图片提供方"
                    value={providers.length}
                    hint="当前已接入"
                  />
                </Col>
                <Col xs={24} sm={8}>
                  <StatCard
                    label="可用来源"
                    value={availableCount}
                    hint="连通性检查通过"
                  />
                </Col>
                <Col xs={24} sm={8}>
                  <StatCard
                    label="已启用"
                    value={enabledCount}
                    hint="参与随机与缓存任务"
                  />
                </Col>
              </Row>
              <div className={styles.toolbar}>
                <Typography.Text type="tertiary">
                  启用后，来源才会参与随机图片与缓存任务。
                </Typography.Text>
                <Button
                  icon={<IconRefresh spin={providersLoading} />}
                  disabled={providersLoading}
                  onClick={() => {
                    void refreshProviders();
                    refreshCacheStats();
                  }}
                >
                  刷新状态
                </Button>
              </div>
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
            </Stack>
          </TabPane>

          <TabPane itemKey="cache" tab="缓存管理">
            <CachePanel
              totalCached={totalCached}
              onCleaned={refreshCacheStats}
            />
          </TabPane>

          <TabPane itemKey="auto-update" tab="自动更新">
            <AutoUpdatePanel
              status={autoUpdateStatus}
              toggling={togglingAutoUpdate}
              togglingMailNotify={togglingMailNotify}
              togglingMessageNotify={togglingMessageNotify}
              starting={startingAutoUpdate}
              onToggleEnabled={(enabled) =>
                void handleToggleAutoUpdate(enabled)
              }
              onToggleMailNotify={(enabled) =>
                void handleToggleMailNotify(enabled)
              }
              onToggleMessageNotify={(enabled) =>
                void handleToggleMessageNotify(enabled)
              }
              onRunNow={() => void handleRunAutoUpdate()}
            />
          </TabPane>
        </Tabs>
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
