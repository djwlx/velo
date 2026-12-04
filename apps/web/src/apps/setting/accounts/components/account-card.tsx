import {
  CheckCircle2,
  LoaderCircle,
  LogIn,
  LogOut,
  QrCode,
  Settings2,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

import { AvatarImage } from '@/components/avatar-image';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import type { AccountProvider, AccountView } from '@/services/accounts';

export interface AccountCardProps {
  provider: AccountProvider;
  account?: AccountView;
  icon: LucideIcon;
  loading: boolean;
  pending: boolean;
  profileName?: string | null;
  avatarUrl?: string | null;
  onConfigure: () => void;
  onRemove: () => void;
  onQrLogin?: () => void;
}

function formatSummary(
  provider: AccountProvider,
  account?: AccountView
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

export function AccountCard({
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
}: AccountCardProps) {
  const configured = account?.configured ?? false;
  const initial = (profileName || provider.name).slice(0, 1);
  const summary = formatSummary(provider, account);

  return (
    <Card className="h-full">
      <CardHeader className="flex-row items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <div
            className="flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/10 text-primary"
            style={{ width: 44, height: 44, flex: '0 0 44px' }}
          >
            {loading ? (
              <Skeleton className="size-full rounded-full" />
            ) : configured && avatarUrl ? (
              <AvatarImage
                src={avatarUrl}
                alt={profileName || `${provider.name} 头像`}
                className="rounded-full object-cover"
                style={{
                  display: 'block',
                  width: 44,
                  height: 44,
                  maxWidth: 44,
                  maxHeight: 44,
                }}
                fallback={
                  <span className="flex size-full items-center justify-center font-medium">
                    {initial}
                  </span>
                }
              />
            ) : (
              <Icon aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0">
            <CardTitle className="truncate">{provider.name}</CardTitle>
            <CardDescription className="truncate">
              {loading ? (
                <Skeleton className="h-4 w-28" />
              ) : configured ? (
                profileName || provider.description
              ) : (
                '尚未添加'
              )}
            </CardDescription>
            {!loading && configured && summary ? (
              <p className="mt-1 truncate text-xs text-muted-foreground">
                {summary}
              </p>
            ) : null}
          </div>
        </div>
        {loading ? (
          <Skeleton className="h-6 w-20 shrink-0 rounded-full" />
        ) : configured ? (
          <Badge variant="secondary">
            <CheckCircle2 data-icon="inline-start" />
            已配置
          </Badge>
        ) : null}
      </CardHeader>
      <CardContent className="flex flex-wrap justify-end gap-2">
        {loading ? (
          <Skeleton className="h-8 w-24 rounded-lg" />
        ) : configured ? (
          <>
            {onQrLogin ? (
              <Button variant="outline" onClick={onQrLogin}>
                <QrCode data-icon="inline-start" />
                扫码登录
              </Button>
            ) : null}
            <Button variant="outline" onClick={onConfigure}>
              <Settings2 data-icon="inline-start" />
              设置
            </Button>
            <Button variant="destructive" onClick={onRemove} disabled={pending}>
              {pending ? (
                <LoaderCircle
                  className="animate-spin"
                  data-icon="inline-start"
                />
              ) : (
                <LogOut data-icon="inline-start" />
              )}
              移除
            </Button>
          </>
        ) : (
          <>
            {onQrLogin ? (
              <Button variant="outline" onClick={onQrLogin}>
                <QrCode data-icon="inline-start" />
                扫码登录
              </Button>
            ) : null}
            <Button onClick={onConfigure}>
              <LogIn data-icon="inline-start" />
              添加
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}
