import { useCallback, useEffect, useRef, useState } from 'react';

import { toast } from '@/lib/toast';
import { saveConfigValues } from '@/services/config';
import {
  getPicProviderList,
  getPicProviderStatus,
} from '@/services/integration';
import type { PicProviderRow } from '@/services/integration';

export function usePicProviders() {
  const [providers, setProviders] = useState<PicProviderRow[]>([]);
  const [providersLoading, setProvidersLoading] = useState(true);
  const [togglingProvider, setTogglingProvider] = useState<string | null>(null);
  const requestControllerRef = useRef<AbortController | null>(null);

  const refreshProviders = useCallback(async () => {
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
                item.provider === status.provider
                  ? { ...item, ...status }
                  : item
              )
            );
          } catch {
            if (controller.signal.aborted) return;
            setProviders((current) =>
              current.map((item) =>
                item.provider === row.provider
                  ? { ...item, available: false }
                  : item
              )
            );
          }
        })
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
    void refreshProviders();
    return () => requestControllerRef.current?.abort();
  }, [refreshProviders]);

  const toggleProvider = useCallback(
    async (provider: PicProviderRow, enabled: boolean) => {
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
          item.provider === provider.provider ? { ...item, enabled } : item
        )
      );
      setTogglingProvider(provider.provider);

      try {
        await saveConfigValues({
          disabledPicProviders: JSON.stringify([...nextDisabled]),
        });
        toast.add({
          type: 'success',
          title: enabled
            ? `已启用 ${provider.providerName}`
            : `已禁用 ${provider.providerName}`,
        });
      } catch {
        setProviders(previous);
      } finally {
        setTogglingProvider(null);
      }
    },
    [providers, togglingProvider]
  );

  return {
    providers,
    providersLoading,
    togglingProvider,
    refreshProviders,
    toggleProvider,
  };
}
