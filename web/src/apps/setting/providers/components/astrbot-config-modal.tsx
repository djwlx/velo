import { useRef, useState } from 'react';
import { Button, Modal } from '@douyinfe/semi-ui';
import type { FormApi } from '@douyinfe/semi-ui/lib/es/form/interface';

import { Form, FormInput } from '@/components/form';
import { useRequestQuery } from '@/hooks/useRequestQuery';
import { toast } from '@/lib/toast';
import { testAstrBotConnection } from '@/services/astrbot';
import { saveConfigValues } from '@/services/config';

import { loadAstrBotConfig } from '../astrbot-config';
import styles from './astrbot-config-modal.module.scss';

type AstrBotFormValues = {
  astrbotBaseUrl: string;
  astrbotApiKey: string;
  astrbotRecipient: string;
};

export function AstrBotConfigModal({
  open,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved?: () => void;
}) {
  const { data, refetch } = useRequestQuery(loadAstrBotConfig);
  const values = data?.data.values;
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const formApiRef = useRef<FormApi | null>(null);

  const handleTestConnection = async () => {
    if (testing) return;
    const formValues = formApiRef.current?.getValues() as
      | Partial<AstrBotFormValues>
      | undefined;
    if (!formValues) return;
    setTesting(true);
    try {
      const result = await testAstrBotConnection({
        baseUrl: String(formValues.astrbotBaseUrl ?? '').trim(),
        apiKey: String(formValues.astrbotApiKey ?? '').trim(),
      });
      if (result.data.connected) {
        toast.add({
          type: 'success',
          title: `AstrBot 连接成功，延迟 ${result.data.latencyMs}ms`,
        });
      } else {
        toast.add({
          type: 'error',
          title: `AstrBot 连接失败：${result.data.error ?? '未知错误'}`,
        });
      }
    } catch {
      // 请求层已经提示错误。
    } finally {
      setTesting(false);
    }
  };

  const onSubmit = async (formValues: AstrBotFormValues) => {
    setSaving(true);
    try {
      await saveConfigValues({
        astrbotBaseUrl: String(formValues.astrbotBaseUrl ?? '')
          .trim()
          .replace(/\/+$/, ''),
        astrbotApiKey: String(formValues.astrbotApiKey ?? '').trim(),
        astrbotRecipient: String(formValues.astrbotRecipient ?? '').trim(),
      });
      toast.add({ type: 'success', title: 'AstrBot 配置已保存' });
      onOpenChange(false);
      onSaved?.();
      await refetch();
    } catch {
      // 请求层已经提示错误。
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      visible={open}
      title="AstrBot 配置"
      centered
      okText="保存"
      cancelText="取消"
      confirmLoading={saving}
      okButtonProps={{ disabled: !values || saving || testing }}
      cancelButtonProps={{ disabled: saving }}
      onOk={() => formApiRef.current?.submitForm()}
      onCancel={() => {
        if (!saving) onOpenChange(false);
      }}
    >
      <Form
        key={values ? 'loaded' : 'loading'}
        disabled={!values || saving}
        getFormApi={(api) => {
          formApiRef.current = api;
        }}
        initValues={{
          astrbotBaseUrl: values?.astrbotBaseUrl ?? 'http://localhost:6185',
          astrbotApiKey: values?.astrbotApiKey ?? '',
          astrbotRecipient: values?.astrbotRecipient ?? '',
        }}
        onSubmit={onSubmit}
      >
        <FormInput
          field="astrbotBaseUrl"
          label="AstrBot 地址"
          required
          placeholder="http://localhost:6185"
          rules={[
            {
              type: 'string',
              max: 2048,
              message: 'AstrBot 地址长度不能超过 2048 个字符',
            },
            {
              pattern: /^https?:\/\/[^\s]+$/i,
              message: '请输入 http:// 或 https:// 开头的地址',
            },
          ]}
        />
        <FormInput
          field="astrbotApiKey"
          label="API Key"
          type="password"
          required
          autoComplete="new-password"
          placeholder="AstrBot OpenAPI v1 开发者 API Key"
          extraText="用于请求头 X-API-Key 鉴权，可在 AstrBot 控制台创建"
          rules={[
            {
              type: 'string',
              max: 4096,
              message: 'API Key 长度不能超过 4096 个字符',
            },
          ]}
        />
        <FormInput
          field="astrbotRecipient"
          label="收件人"
          required
          placeholder="webchat:FriendMessage:openapi_probe"
          extraText="自动更新消息通知的接收目标 UMO，可在 AstrBot 会话中查看"
          rules={[
            {
              type: 'string',
              max: 512,
              message: '收件人长度不能超过 512 个字符',
            },
            {
              pattern: /^\S+$/,
              message: '收件人不能包含空白字符',
            },
          ]}
        />
        <div className={styles.testAction}>
          <Button
            htmlType="button"
            theme="outline"
            type="tertiary"
            loading={testing}
            disabled={!values || saving}
            onClick={() => void handleTestConnection()}
          >
            测试连接
          </Button>
        </div>
      </Form>
    </Modal>
  );
}
