import { useCallback, useEffect, useRef, useState } from 'react';
import { IconRefresh } from '@douyinfe/semi-icons';
import { Button, Card, Descriptions, Modal, Space, Switch, Table, Tag } from '@douyinfe/semi-ui';
import type { ColumnProps } from '@douyinfe/semi-ui/lib/es/table';

import { withAuth } from '@/components/permission';
import { useRequestQuery } from '@/hooks/useRequestQuery';
import { toast } from '@/lib/toast';
import { saveConfigValues } from '@/services/config';
import {
  getPicProviderList,
  getPicProviderStatus,
} from '@/services/integration';
import type { PicProviderRow } from '@/services/integration';
import { clearPics, clearVideos, get115CacheStats } from '@/services/pan115';

import styles from './index.module.scss';

type ClearTarget = 'pic' | 'video';

const CLEAR_LABELS: Record<ClearTarget, string> = {
  pic: '缓存图片',
  video: '缓存视频',
};

const CATEGORY_LABELS: Record<PicProviderRow['category'], string> = {
  1: '三次元',
  2: '二次元',
};

function AdminDashboardPage() {
  const { data, refetch } = useRequestQuery(get115CacheStats);
  const stats = data?.data;
  const [clearTarget, setClearTarget] = useState<ClearTarget>('pic');
  const [clearOpen, setClearOpen] = useState(false);
  const [clearing, setClearing] = useState(false);

  const [providers, setProviders] = useState<PicProviderRow[]>([]);
  const [providersLoading, setProvidersLoading] = useState(true);
  const [togglingProvider, setTogglingProvider] = useState<string | null>(null);
  const requestControllerRef = useRef<AbortController | null>(null);

  const loadProviders = useCallback(async () => {
    requestControllerRef.current?.abort();
    const controller = new AbortController();
    requestControllerRef.current = controller;
    setProvidersLoading(true);

    try {
      const list = await getPicProviderList();
      if (controller.signal.aborted) return;
      const rows: PicProviderRow[] = list.data.map((item) => ({
        ...item,
        available: null,
      }));
      setProviders(rows);

      await Promise.allSettled(
        rows.map(async (row) => {
          try {
            const result = await getPicProviderStatus(row.provider, {
              signal: controller.signal,
            });
            const status = result.data[0];
            if (!status || controller.signal.aborted) return;
            setProviders((current) =>
              current.map((item) =>
                item.provider === status.provider ? { ...item, ...status } : item,
              ),
            );
          } catch {
            if (controller.signal.aborted) return;
            setProviders((current) =>
              current.map((item) =>
                item.provider === row.provider ? { ...item, available: false } : item,
              ),
            );
          }
        }),
      );
    } catch {
      if (!controller.signal.aborted) {
        toast.add({ type: 'error', title: '获取图片提供方状态失败' });
      }
    } finally {
      if (requestControllerRef.current === controller) {
        requestControllerRef.current = null;
        setProvidersLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadProviders();
    return () => requestControllerRef.current?.abort();
  }, [loadProviders]);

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

  const handleToggleProvider = async (provider: PicProviderRow, enabled: boolean) => {
    if (togglingProvider) return;
    const disabledKeys = providers
      .filter((item) => !item.enabled)
      .map((item) => item.provider);
    const nextDisabled = new Set(disabledKeys);
    if (enabled) nextDisabled.delete(provider.provider);
    else nextDisabled.add(provider.provider);

    const previous = providers;
    setProviders((current) =>
      current.map((item) =>
        item.provider === provider.provider ? { ...item, enabled } : item,
      ),
    );
    setTogglingProvider(provider.provider);

    try {
      await saveConfigValues({
        disabledPicProviders: JSON.stringify([...nextDisabled]),
      });
      toast.add({
        type: 'success',
        title: enabled ? `已启用 ${provider.providerName}` : `已禁用 ${provider.providerName}`,
      });
    } catch {
      setProviders(previous);
    } finally {
      setTogglingProvider(null);
    }
  };

  const previewProvider = (provider: PicProviderRow) => {
    const url = `/api/integration/pic/random?provider=${encodeURIComponent(provider.provider)}&mode=image`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const providerColumns: ColumnProps<PicProviderRow>[] = [
    {
      key: 'provider',
      dataIndex: 'providerName',
      title: '提供方',
      render: (_value, item) => `${item.providerName} (${item.provider})`,
    },
    {
      key: 'category',
      dataIndex: 'category',
      title: '分类',
      render: (_value, item) => (
        <Tag color={item.category === 2 ? 'purple' : 'blue'}>
          {CATEGORY_LABELS[item.category]}
        </Tag>
      ),
    },
    {
      key: 'available',
      dataIndex: 'available',
      title: '可用状态',
      render: (_value, item) =>
        item.available === null ? (
          <Tag color="grey">检查中</Tag>
        ) : (
          <Tag color={item.available ? 'green' : 'red'}>
            {item.available ? '可用' : '不可用'}
          </Tag>
        ),
    },
    {
      key: 'enabled',
      dataIndex: 'enabled',
      title: '启用',
      render: (_value, item) => (
        <Switch
          checked={item.enabled}
          loading={togglingProvider === item.provider}
          disabled={
            providersLoading || (togglingProvider !== null && togglingProvider !== item.provider)
          }
          aria-label={`${item.enabled ? '禁用' : '启用'} ${item.providerName}`}
          onChange={(checked) => void handleToggleProvider(item, checked)}
        />
      ),
    },
    {
      key: 'actions',
      title: '操作',
      width: 100,
      render: (_value, item) => (
        <Button
          theme="borderless"
          type="primary"
          size="small"
          disabled={!item.enabled || item.available === null}
          aria-label={`预览 ${item.providerName}`}
          onClick={() => previewProvider(item)}
        >
          预览
        </Button>
      ),
    },
  ];

  const dashboard = [
    { key: '缓存图片数量', value: stats?.cachedRandomPicCount ?? '-' },
    { key: '缓存视频数量', value: stats?.cachedRandomVideoCount ?? '-' },
  ];

  const clearLabel = CLEAR_LABELS[clearTarget];

  return (
    <>
      <Card bordered={false} title="仪表盘">
        <Descriptions data={dashboard} />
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
          确定要清空全部{clearLabel}吗？清空后随机页面将取不到内容，直到重新缓存文件列表。
        </Modal>
      </Card>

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
              if (!providersLoading) void loadProviders();
            }}
          />
        }
      >
        <Table<PicProviderRow>
          bordered={false}
          dataSource={providers}
          columns={providerColumns}
          rowKey="provider"
          loading={providersLoading && providers.length === 0}
          pagination={false}
        />
      </Card>
    </>
  );
}

export default withAuth(AdminDashboardPage, { permission: 'admin' });
