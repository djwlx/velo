import { IconLoading } from '@douyinfe/semi-icons';

import { StateShell } from '../state-shell';

export function Loading() {
  return (
    <StateShell>
      <IconLoading spin size="large" />
    </StateShell>
  );
}
