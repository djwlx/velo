import { Dropdown, Typography } from '@douyinfe/semi-ui';

import { useRequestQuery } from '@/hooks/useRequestQuery';
import { getVersion } from '@/services/config';

export function VersionBadge() {
  const { data } = useRequestQuery(getVersion);
  const version = data?.data.version;

  if (!version) return null;

  return (
    <Dropdown.Item disabled>
      <Typography.Text type="tertiary" size="small">
        版本 v{version}
      </Typography.Text>
    </Dropdown.Item>
  );
}
