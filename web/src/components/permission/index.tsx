import type { ComponentType } from 'react';

import { Loading } from '@/components/states/loading';
import { NeedAuth } from '@/components/states/need-auth';
import { NoPermission } from '@/components/states/no-permission';
import { useUser } from '@/stores/user';
import { hasPermission } from '@/utils/permission';
import type { PermissionRequirement } from '@/utils/permission';

interface WithAuthOptions {
  permission?: PermissionRequirement;
}

export function withAuth<P extends object>(
  Component: ComponentType<P>,
  { permission }: WithAuthOptions = {}
) {
  function WithAuth(props: P) {
    const initialized = useUser((state) => state.initialized);
    const user = useUser((state) => state.user);
    const permissions = useUser((state) => state.permissions);

    if (!initialized) return <Loading />;
    if (!user) return <NeedAuth />;
    if (!hasPermission(permissions, permission)) {
      return <NoPermission />;
    }

    return <Component {...props} />;
  }

  return WithAuth;
}
