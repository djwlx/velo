import {
  IconCheckCircleStroked,
  IconExit,
  IconLoading,
  IconPlus,
  IconQrCode,
  IconSetting,
} from '@douyinfe/semi-icons';

import type { SemiIconComponent } from '@/lib/semi-icon';
import { useAvatarSrc } from '@/hooks/useAvatarSrc';

import Avatar from '@douyinfe/semi-ui/lib/es/avatar';
import Button from '@douyinfe/semi-ui/lib/es/button';
import Card from '@douyinfe/semi-ui/lib/es/card';
import Skeleton from '@douyinfe/semi-ui/lib/es/skeleton';
import Tag from '@douyinfe/semi-ui/lib/es/tag';
import type { ProviderDefinition, ProviderView } from '@/services/providers';

import styles from './provider-card.module.scss';

export interface ProviderCardProps {
  provider: ProviderDefinition;
  account?: ProviderView;
  icon: SemiIconComponent;
  loading: boolean;
  pending: boolean;
  profileName?: string | null;
  avatarUrl?: string | null;
  onConfigure: () => void;
  onRemove: () => void;
  onQrLogin?: () => void;
}

function formatSummary(
  provider: ProviderDefinition,
  account?: ProviderView
): string {
  if (!account?.configured) return '';

  return provider.fields
    .filter((field) => !field.secret)
    .flatMap((field) => {
      const value = account.config[field.key];
      if (value === undefined) return [];
      const display =
        typeof value === 'boolean' ? (value ? '开启' : '关闭') : String(value);
      return `${field.label}：${display}`;
    })
    .join(' · ');
}

export function ProviderCard({
  provider,
  account,
  icon: Icon,
  loading,
  pending,
  profileName,
  avatarUrl,
  onConfigure,
  onRemove,
  onQrLogin,
}: ProviderCardProps) {
  const configured = account?.configured ?? false;
  const initial = (profileName || provider.name).slice(0, 1);
  const summary = formatSummary(provider, account);
  const avatarSrc = useAvatarSrc(avatarUrl ?? '');

  return (
    <Card>
      <div>
        <div>
          <div>
            {loading ? (
              <Skeleton.Title />
            ) : configured && avatarUrl ? (
              <Avatar
                src={avatarSrc ?? undefined}
                alt={profileName || `${provider.name} 头像`}
                shape="circle"
                className={styles.avatar}
              >
                {initial}
              </Avatar>
            ) : (
              <Icon aria-hidden="true" />
            )}
          </div>
          <div>
            <h3>{provider.name}</h3>
            <p>
              {loading ? (
                <Skeleton.Title />
              ) : configured ? (
                profileName || provider.description
              ) : (
                '尚未添加'
              )}
            </p>
            {!loading && configured && summary ? <p>{summary}</p> : null}
          </div>
        </div>
        {loading ? (
          <Skeleton.Title />
        ) : configured ? (
          <Tag color="grey">
            <IconCheckCircleStroked />
            已配置
          </Tag>
        ) : null}
      </div>
      <div>
        {loading ? (
          <Skeleton.Title />
        ) : configured ? (
          <>
            {onQrLogin ? (
              <Button
                theme="outline"
                type="tertiary"
                icon={<IconQrCode />}
                onClick={onQrLogin}
              >
                扫码登录
              </Button>
            ) : null}
            <Button
              theme="outline"
              type="tertiary"
              icon={<IconSetting />}
              onClick={onConfigure}
            >
              设置
            </Button>
            <Button
              type="danger"
              icon={pending ? <IconLoading spin /> : <IconExit />}
              onClick={onRemove}
              disabled={pending}
            >
              移除
            </Button>
          </>
        ) : (
          <>
            {onQrLogin ? (
              <Button
                theme="outline"
                type="tertiary"
                icon={<IconQrCode />}
                onClick={onQrLogin}
              >
                扫码登录
              </Button>
            ) : null}
            <Button icon={<IconPlus />} onClick={onConfigure}>
              添加
            </Button>
          </>
        )}
      </div>
    </Card>
  );
}
