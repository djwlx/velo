import { useRef, useState } from 'react';
import { Button, Modal } from '@douyinfe/semi-ui';
import type { FormApi } from '@douyinfe/semi-ui/lib/es/form/interface';

import { Form, FormInput } from '@/components/form';
import { useRequestQuery } from '@/hooks/useRequestQuery';
import { toast } from '@/lib/toast';
import { testCloudflareImageConnection } from '@/services/cloudflare-image';
import { saveConfigValues } from '@/services/config';

import { loadCloudflareImageConfig } from '../../cloudflare-image-config';
import styles from './index.module.scss';

type CloudflareImageFormValues = {
  cloudflareImageBaseUrl: string;
  cloudflareImageApiToken: string;
};

export function CloudflareImageConfigModal({
  open,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved?: () => void;
}) {
  const { data, refetch } = useRequestQuery(loadCloudflareImageConfig);
  const values = data?.data.values;
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const formApiRef = useRef<FormApi | null>(null);

  const handleTestConnection = async () => {
    if (testing) return;
    const formValues = formApiRef.current?.getValues() as
      | Partial<CloudflareImageFormValues>
      | undefined;
    if (!formValues) return;
    setTesting(true);
    try {
      const result = await testCloudflareImageConnection({
        baseUrl: String(formValues.cloudflareImageBaseUrl ?? '').trim(),
        apiToken: String(formValues.cloudflareImageApiToken ?? '').trim(),
      });
      if (result.data.connected) {
        toast.add({
          type: 'success',
          title: `Cloudflare Image 连接成功，延迟 ${result.data.latencyMs}ms`,
        });
      } else {
        toast.add({
          type: 'error',
          title: `Cloudflare Image 连接失败：${result.data.error ?? '未知错误'}`,
        });
      }
    } catch {
      // 请求层已经提示错误。
    } finally {
      setTesting(false);
    }
  };

  const onSubmit = async (formValues: CloudflareImageFormValues) => {
    setSaving(true);
    try {
      await saveConfigValues({
        cloudflareImageBaseUrl: String(formValues.cloudflareImageBaseUrl ?? '')
          .trim()
          .replace(/\/+$/, ''),
        cloudflareImageApiToken: String(
          formValues.cloudflareImageApiToken ?? ''
        ).trim(),
      });
      toast.add({ type: 'success', title: 'Cloudflare Image 配置已保存' });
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
      title="Cloudflare Image 配置"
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
          cloudflareImageBaseUrl: values?.cloudflareImageBaseUrl ?? '',
          cloudflareImageApiToken: values?.cloudflareImageApiToken ?? '',
        }}
        onSubmit={onSubmit}
      >
        <FormInput
          field="cloudflareImageBaseUrl"
          label="站点地址"
          required
          placeholder="https://your.domain"
          extraText="CloudFlare ImgBed 站点的访问地址，无需填写 /api 后缀"
          rules={[
            {
              type: 'string',
              max: 2048,
              message: '站点地址长度不能超过 2048 个字符',
            },
            {
              pattern: /^https?:\/\/[^\s]+$/i,
              message: '请输入 http:// 或 https:// 开头的地址',
            },
          ]}
        />
        <FormInput
          field="cloudflareImageApiToken"
          label="API Token"
          type="password"
          required
          autoComplete="new-password"
          placeholder="imgbed_..."
          extraText="在管理界面 → 系统设置 → 安全设置 → API Token 管理中生成；连接检测需要 list 权限"
          rules={[
            {
              type: 'string',
              max: 4096,
              message: 'API Token 长度不能超过 4096 个字符',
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
