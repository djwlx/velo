import { useRef, useState } from 'react';
import { Button, Modal } from '@douyinfe/semi-ui';
import type { FormApi } from '@douyinfe/semi-ui/lib/es/form/interface';

import { Form, FormInput, FormSwitch } from '@/components/form';
import { useRequestQuery } from '@/hooks/useRequestQuery';
import { toast } from '@/lib/toast';
import {
  saveConfigValues,
  testMailConnection,
} from '@/services/config';

import { loadMailConfig } from '../mail-config';
import styles from './email-config-modal.module.scss';

type MailFormValues = {
  mailHost: string;
  mailPort: string;
  mailSecure: boolean;
  mailUser: string;
  mailPassword: string;
  mailFrom: string;
  mailFromName: string;
};

export function EmailConfigModal({
  open,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved?: () => void;
}) {
  const { data, refetch } = useRequestQuery(loadMailConfig);
  const values = data?.data.values;
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const formApiRef = useRef<FormApi | null>(null);

  const handleTestConnection = async () => {
    if (testing) return;
    const formValues = formApiRef.current?.getValues() as Partial<MailFormValues> | undefined;
    if (!formValues) return;
    setTesting(true);
    try {
      const result = await testMailConnection({
        host: String(formValues.mailHost ?? '').trim(),
        port: String(formValues.mailPort ?? '').trim(),
        secure: formValues.mailSecure !== false,
      });
      if (result.data.connected) {
        toast.add({
          type: 'success',
          title: `SMTP 连接成功，延迟 ${result.data.latencyMs}ms`,
        });
      } else {
        toast.add({
          type: 'error',
          title: `SMTP 连接失败：${result.data.error ?? '未知错误'}`,
        });
      }
    } catch {
      // 请求层已经提示错误。
    } finally {
      setTesting(false);
    }
  };

  const onSubmit = async (formValues: MailFormValues) => {
    setSaving(true);
    try {
      await saveConfigValues({
        mailHost: String(formValues.mailHost ?? '').trim(),
        mailPort: String(formValues.mailPort ?? '').trim(),
        mailSecure: formValues.mailSecure ? 'true' : 'false',
        mailUser: String(formValues.mailUser ?? '').trim(),
        mailPassword: String(formValues.mailPassword ?? ''),
        mailFrom: String(formValues.mailFrom ?? '').trim(),
        mailFromName: String(formValues.mailFromName ?? '').trim(),
      });
      toast.add({ type: 'success', title: '邮箱配置已保存' });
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
      title="邮箱配置"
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
          mailFrom: values?.mailFrom ?? '',
          mailFromName: values?.mailFromName ?? '',
          mailHost: values?.mailHost ?? '',
          mailPort: values?.mailPort || '465',
          mailSecure: values ? values.mailSecure !== 'false' : true,
          mailUser: values?.mailUser ?? '',
          mailPassword: values?.mailPassword ?? '',
        }}
        onSubmit={onSubmit}
      >
        <FormInput
          field="mailFrom"
          label="发件人邮箱"
          type="email"
          required
          autoComplete="email"
          placeholder="noreply@example.com"
          rules={[
            {
              type: 'string',
              max: 320,
              message: '发件人邮箱长度不能超过 320 个字符',
            },
            {
              pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
              message: '请输入正确的邮箱地址',
            },
          ]}
        />
        <FormInput
          field="mailFromName"
          label="发件人名称"
          placeholder="Velo"
          rules={[
            {
              type: 'string',
              max: 100,
              message: '发件人名称长度不能超过 100 个字符',
            },
          ]}
        />
        <FormInput
          field="mailHost"
          label="SMTP 服务器"
          required
          placeholder="smtp.example.com"
          rules={[
            {
              type: 'string',
              max: 255,
              message: 'SMTP 服务器长度不能超过 255 个字符',
            },
          ]}
        />
        <FormInput
          field="mailPort"
          label="SMTP 端口"
          required
          placeholder="465"
          rules={[
            {
              pattern: /^\d+$/,
              message: '请输入正确的端口号',
            },
            {
              validator: (_rule, value) => {
                const port = Number(String(value ?? '').trim());
                if (!Number.isSafeInteger(port) || port < 1 || port > 65535) {
                  return new Error('端口范围应为 1-65535');
                }
                return true;
              },
            },
          ]}
        />
        <FormSwitch
          field="mailSecure"
          label="使用 SSL/TLS"
          extraText="常见配置：465 端口开启，587 端口关闭"
        />
        <FormInput
          field="mailUser"
          label="SMTP 用户名"
          required
          autoComplete="username"
          placeholder="通常为发件人邮箱"
          rules={[
            {
              type: 'string',
              max: 320,
              message: 'SMTP 用户名长度不能超过 320 个字符',
            },
          ]}
        />
        <FormInput
          field="mailPassword"
          label="SMTP 密码 / 授权码"
          type="password"
          required
          autoComplete="new-password"
          rules={[
            {
              type: 'string',
              max: 2048,
              message: 'SMTP 密码长度不能超过 2048 个字符',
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
