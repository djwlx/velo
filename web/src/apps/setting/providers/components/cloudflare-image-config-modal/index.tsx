import { useRef, useState } from 'react';
import { Button, Modal } from '@douyinfe/semi-ui';
import type { FormApi } from '@douyinfe/semi-ui/lib/es/form/interface';

import { Form, FormInput, FormSelect, FormTextArea } from '@/components/form';
import { useRequestQuery } from '@/hooks/useRequestQuery';
import { toast } from '@/lib/toast';
import { testCloudflareImageConnection } from '@/services/cloudflare-image';
import { saveConfigValues } from '@/services/config';

import { loadCloudflareImageConfig } from '../../cloudflare-image-config';
import styles from './index.module.scss';

type CloudflareImageFormValues = {
  cloudflareImageBaseUrl: string;
  cloudflareImageApiToken: string;
  cloudflareImageUploadFolder: string;
  cloudflareImageSmallChannelName: string;
  cloudflareImageLargeChannelName: string;
  cloudflareImageLargeChannelType: string;
  cloudflareImageUploadThread: string;
};

const LARGE_CHANNEL_TYPE_OPTIONS = [
  { label: '留空（回退普通上传）', value: '' },
  { label: 'Hugging Face（LFS 直传）', value: 'huggingface' },
  { label: 'Telegram（分片上传）', value: 'telegram' },
  { label: 'Cloudflare R2（分片上传）', value: 'cfr2' },
  { label: 'S3（分片上传）', value: 's3' },
  { label: 'Discord（分片上传）', value: 'discord' },
];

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
        cloudflareImageUploadFolder: String(
          formValues.cloudflareImageUploadFolder ?? ''
        ).trim(),
        cloudflareImageSmallChannelName: String(
          formValues.cloudflareImageSmallChannelName ?? ''
        ).trim(),
        cloudflareImageLargeChannelName: String(
          formValues.cloudflareImageLargeChannelName ?? ''
        ).trim(),
        cloudflareImageLargeChannelType: String(
          formValues.cloudflareImageLargeChannelType ?? ''
        ).trim(),
        cloudflareImageUploadThread: String(
          formValues.cloudflareImageUploadThread ?? ''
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
          cloudflareImageUploadFolder:
            values?.cloudflareImageUploadFolder ?? '',
          cloudflareImageSmallChannelName:
            values?.cloudflareImageSmallChannelName ?? '',
          cloudflareImageLargeChannelName:
            values?.cloudflareImageLargeChannelName ?? '',
          cloudflareImageLargeChannelType:
            values?.cloudflareImageLargeChannelType ?? '',
          cloudflareImageUploadThread:
            values?.cloudflareImageUploadThread || '3',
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
          mode="password"
          field="cloudflareImageApiToken"
          label="API Token"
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
        <FormInput
          field="cloudflareImageUploadFolder"
          label="上传文件夹"
          placeholder="img/test"
          extraText="可选，相对图床根目录的上传目录；留空上传到根目录"
          rules={[
            {
              type: 'string',
              max: 512,
              message: '上传文件夹长度不能超过 512 个字符',
            },
          ]}
        />
        <FormTextArea
          field="cloudflareImageSmallChannelName"
          label="普通文件渠道名称"
          rows={3}
          autosize={{ minRows: 2, maxRows: 6 }}
          placeholder={'telegram-main\ncfr2-main'}
          extraText="小于 20MB 的普通文件使用，每行或逗号填写一个图床后端配置的渠道名称，上传时随机选择一个"
          rules={[
            {
              type: 'string',
              max: 4096,
              message: '渠道名称配置长度不能超过 4096 个字符',
            },
          ]}
        />
        <FormInput
          field="cloudflareImageLargeChannelName"
          label="大文件渠道名称"
          placeholder="huggingface-main"
          extraText="大文件上传使用；大文件回退普通上传时也使用该渠道名称"
          rules={[
            {
              type: 'string',
              max: 256,
              message: '渠道名称长度不能超过 256 个字符',
            },
          ]}
        />
        <FormSelect
          field="cloudflareImageLargeChannelType"
          label="大文件渠道类型"
          optionList={LARGE_CHANNEL_TYPE_OPTIONS}
          extraText="Hugging Face 使用 LFS 直传（支持秒传和分片）；其余类型使用分片上传；留空回退普通上传"
        />
        <FormInput
          field="cloudflareImageUploadThread"
          label="上传线程数"
          placeholder="3"
          extraText="Hugging Face 分片直传和分片上传的并发线程数，默认 3，最大 32"
          rules={[
            {
              pattern: /^\d*$/,
              message: '请输入 1-32 的整数',
            },
            {
              validator: (_rule, value) => {
                const raw = String(value ?? '').trim();
                if (!raw) return true;
                const thread = Number(raw);
                if (
                  !Number.isSafeInteger(thread) ||
                  thread < 1 ||
                  thread > 32
                ) {
                  return new Error('上传线程数范围应为 1-32');
                }
                return true;
              },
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
