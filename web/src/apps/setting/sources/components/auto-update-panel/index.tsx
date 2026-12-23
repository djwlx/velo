import {
  Button,
  Card,
  Col,
  Descriptions,
  Row,
  Space,
  Switch,
  Tag,
  Typography,
} from '@douyinfe/semi-ui';

import type { PicAutoUpdateStatus } from '@/services/integration';
import { Stack } from '@/components/stack';

const dateTimeFormatter = new Intl.DateTimeFormat('zh-CN', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

function formatTime(value: number | null | undefined): string {
  return value ? dateTimeFormatter.format(new Date(value)) : '暂无';
}

export function AutoUpdatePanel({
  status,
  toggling,
  togglingMailNotify,
  togglingMessageNotify,
  starting,
  onToggleEnabled,
  onToggleMailNotify,
  onToggleMessageNotify,
  onRefresh,
  onRunNow,
}: {
  status: PicAutoUpdateStatus | null;
  toggling: boolean;
  togglingMailNotify: boolean;
  togglingMessageNotify: boolean;
  starting: boolean;
  onToggleEnabled: (enabled: boolean) => void;
  onToggleMailNotify: (enabled: boolean) => void;
  onToggleMessageNotify: (enabled: boolean) => void;
  onRefresh: () => void;
  onRunNow: () => void;
}) {
  const enabled = status?.enabled ?? false;
  const providerCount = status?.providers.length ?? 0;
  const running = status?.running ?? false;

  return (
    <Row gutter={[16, 16]}>
      <Col xs={24} lg={12}>
        <Card title="自动更新设置">
          <Stack spacing={16}>
            <Row type="flex" justify="space-between" align="middle">
              <Space vertical align="start" spacing={0}>
                <Typography.Text strong>启用自动更新</Typography.Text>
                <Typography.Text type="tertiary" size="small">
                  按提供方开关定时抓取新内容
                </Typography.Text>
              </Space>
              <Switch
                checked={enabled}
                loading={toggling}
                aria-label="启用自动更新"
                onChange={onToggleEnabled}
              />
            </Row>
            <Row type="flex" justify="space-between" align="middle">
              <Typography.Text>邮件通知</Typography.Text>
              <Switch
                checked={status?.mailNotify ?? false}
                loading={togglingMailNotify}
                aria-label="邮件通知"
                onChange={onToggleMailNotify}
              />
            </Row>
            <Row type="flex" justify="space-between" align="middle">
              <Typography.Text>消息通知</Typography.Text>
              <Switch
                checked={status?.messageNotify ?? false}
                loading={togglingMessageNotify}
                aria-label="消息通知"
                onChange={onToggleMessageNotify}
              />
            </Row>
          </Stack>
        </Card>
      </Col>

      <Col xs={24} lg={12}>
        <Card
          title="运行状态"
          headerExtraContent={
            <Space>
              <Button onClick={onRefresh}>刷新状态</Button>
              <Button
                type="primary"
                loading={starting}
                disabled={providerCount === 0 || running}
                onClick={onRunNow}
              >
                立即执行
              </Button>
            </Space>
          }
        >
          <Descriptions
            column={1}
            data={[
              {
                key: '运行状态',
                value: (
                  <Tag color={running ? 'blue' : 'grey'}>
                    {running ? '运行中' : '空闲'}
                  </Tag>
                ),
              },
              {
                key: '更新提供方',
                value: `${providerCount} 个`,
              },
              {
                key: '上次执行',
                value: formatTime(status?.lastRunAt),
              },
              {
                key: '下次执行',
                value: enabled ? formatTime(status?.nextRunAt) : '未启用',
              },
            ]}
          />
        </Card>
      </Col>
    </Row>
  );
}
