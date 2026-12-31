import { useMemo } from 'react';
import { Select } from '@douyinfe/semi-ui';

import { useGalleryProviders } from './useGalleryProviders';
import styles from './index.module.scss';

export function ProviderFilter({
  value,
  onChange,
}: {
  value?: string;
  onChange: (value?: string) => void;
}) {
  const providers = useGalleryProviders();
  const options = useMemo(
    () => [
      { label: '全部提供方', value: '' },
      ...providers
        .filter((provider) => provider.enabled)
        .map((provider) => ({
          label: provider.providerName,
          value: provider.provider,
        })),
    ],
    [providers]
  );

  return (
    <Select
      className={styles.select}
      value={value ?? ''}
      optionList={options}
      insetLabel="提供方"
      onChange={(next) =>
        onChange(typeof next === 'string' && next ? next : undefined)
      }
    />
  );
}
