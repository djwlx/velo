import { useState } from 'react';
import { Cloud } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

import { withAuth } from '@/components/permission';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { useRequestQuery } from '@/hooks/useRequestQuery';
import {
  getAccounts,
  removeAccount,
  type AccountProvider,
} from '@/services/accounts';
import { get115AccountStatus } from '@/services/pan115';

import { Account115LoginDialog } from './components/115-login-dialog';
import { AccountCard } from './components/account-card';
import { AccountConfigDialog } from './components/account-config-dialog';

const PROVIDER_ICONS: Record<string, LucideIcon> = {
  '115': Cloud,
};

function AccountConfigPage() {
  const { data, loading, refetch } = useRequestQuery(getAccounts);
  const { data: statusData, refetch: refetchStatus } =
    useRequestQuery(get115AccountStatus);
  const [editingProvider, setEditingProvider] = useState<AccountProvider | null>(
    null
  );
  const [qrLoginOpen, setQrLoginOpen] = useState(false);
  const [removingProvider, setRemovingProvider] = useState<string | null>(null);

  const providers = data?.data.providers ?? [];
  const accountsByProvider = new Map(
    (data?.data.accounts ?? []).map((account) => [account.provider, account])
  );
  const profile = statusData?.data.profile ?? null;
  const editingAccount = editingProvider
    ? accountsByProvider.get(editingProvider.id)
    : undefined;

  const refreshAll = async () => {
    await Promise.all([refetch(), refetchStatus()]);
  };

  const handleRemove = async (provider: AccountProvider) => {
    setRemovingProvider(provider.id);
    try {
      await removeAccount(provider.id);
      toast.add({ type: 'success', title: `${provider.name} 已移除` });
      await refreshAll();
    } catch {
      // The request layer displays the error.
    } finally {
      setRemovingProvider(null);
    }
  };

  return (
    <main className="flex min-h-0 flex-1 justify-center overflow-auto px-4 py-6">
      <div className="flex w-full max-w-4xl flex-col gap-6">
        <header className="flex flex-col gap-1">
          <h1 className="text-xl font-semibold">账户配置</h1>
          <p className="text-sm text-muted-foreground">
            每种账户只能添加一个，配置会保存在本地。
          </p>
        </header>

        {loading && providers.length === 0 ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <Skeleton className="h-48 rounded-xl" />
          </div>
        ) : (
          <section
            aria-label="外部账户"
            className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
          >
            {providers.map((provider) => {
              const is115 = provider.id === '115';
              return (
                <AccountCard
                  key={provider.id}
                  provider={provider}
                  account={accountsByProvider.get(provider.id)}
                  icon={PROVIDER_ICONS[provider.id] ?? Cloud}
                  loading={loading}
                  pending={removingProvider === provider.id}
                  profileName={is115 ? (profile?.userName ?? null) : null}
                  avatarUrl={is115 ? (profile?.avatarUrl ?? null) : null}
                  onConfigure={() => setEditingProvider(provider)}
                  onRemove={() => void handleRemove(provider)}
                  onQrLogin={
                    provider.login === 'qrcode'
                      ? () => setQrLoginOpen(true)
                      : undefined
                  }
                />
              );
            })}
          </section>
        )}
      </div>

      <AccountConfigDialog
        provider={editingProvider}
        account={editingAccount}
        open={editingProvider !== null}
        onOpenChange={(open) => {
          if (!open) setEditingProvider(null);
        }}
        onSaved={refreshAll}
      />

      <Account115LoginDialog
        open={qrLoginOpen}
        onOpenChange={setQrLoginOpen}
        onLoginSuccess={refreshAll}
      />
    </main>
  );
}

export default withAuth(AccountConfigPage, { permission: 'admin' });
