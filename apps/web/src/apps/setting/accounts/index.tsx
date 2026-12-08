import { useState } from 'react';
import { IconCloud } from '@douyinfe/semi-icons';
import type { SemiIconComponent } from '@/lib/semi-icon';

import { withAuth } from '@/components/permission';
import { Skeleton } from '@douyinfe/semi-ui';
import { toast } from '@/lib/toast';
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


const PROVIDER_ICONS: Record<string, SemiIconComponent> = {
  '115': IconCloud,
};

function AccountConfigPage() {
  const { data, loading, refetch } = useRequestQuery(getAccounts);
  const { data: statusData, refetch: refetchStatus } =
    useRequestQuery(get115AccountStatus);
  const [editingProvider, setEditingProvider] =
    useState<AccountProvider | null>(null);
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
    <main>
      <div>
        <header>
          <h1>账户配置</h1>
          <p>每种账户只能添加一个，配置会保存在本地。</p>
        </header>

        {loading && providers.length === 0 ? (
          <div>
            <Skeleton.Title />
          </div>
        ) : (
          <section aria-label="外部账户">
            {providers.map((provider) => {
              const is115 = provider.id === '115';
              return (
                <AccountCard
                  key={provider.id}
                  provider={provider}
                  account={accountsByProvider.get(provider.id)}
                  icon={PROVIDER_ICONS[provider.id] ?? IconCloud}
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
