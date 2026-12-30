import { useRef, useState } from 'react';
import { Button, Modal } from '@douyinfe/semi-ui';
import type { FormApi } from '@douyinfe/semi-ui/lib/es/form/interface';

import {
  Form,
  FormInput,
  FormSelect,
  FormSwitch,
  FormTextArea,
} from '@/components/form';
import { useConfigOnOpen } from '@/hooks/useConfigOnOpen';
import { toast } from '@/lib/toast';
import {
  saveConfigValues,
  type ConfigValues,
} from '@/services/config';
import { testMangaProvider } from '@/services/manga';

import { loadEhentaiConfig } from '../../manga-config';

type EhentaiFormValues = {
  ehentaiBaseUrl: string;
  ehentaiUsername: string;
  ehentaiCookie: string;
  ehentaiLocalProxy: boolean;
};

const SITE_OPTIONS = [
  { label: '主站（e-hentai.org）', value: 'https://e-hentai.org' },
  { label: '里站（exhentai.org）', value: 'https://exhentai.org' },
];

export function EhentaiConfigModal({
  open,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved?: () => void;
}) {
  const { values, loadFailed } = useConfigOnOpen<ConfigValues>(
    loadEhentaiConfig,
    open
  );
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const formApiRef = useRef<FormApi | null>(null);
  const savedSite = values?.ehentaiBaseUrl?.includes('exhentai')
    ? 'https://exhentai.org'
    : 'https://e-hentai.org';

  const handleTest = async () => {
    if (testing) return;
    const formValues = formApiRef.current?.getValues() as
      | Partial<EhentaiFormValues>
      | undefined;
    if (!formValues) return;
    setTesting(true);
    try {
      const result = await testMangaProvider('ehentai', {
        baseUrl: String(formValues.ehentaiBaseUrl ?? ''),
        cookie: String(formValues.ehentaiCookie ?? '').trim(),
      });
      const { available, message } = result.data;
      toast.add({
        type: available ? 'success' : 'error',
        title: available
          ? `E-Hentai 连接成功${message ? `：${message}` : ''}`
          : `E-Hentai 连接失败${message ? `：${message}` : ''}`,
      });
    } catch {
      // 请求层已经提示错误。
    } finally {
      setTesting(false);
    }
  };

  const onSubmit = async (formValues: EhentaiFormValues) => {
    setSaving(true);
    try {
      await saveConfigValues({
        ehentaiBaseUrl: String(formValues.ehentaiBaseUrl ?? ''),
        ehentaiUsername: String(formValues.ehentaiUsername ?? '').trim(),
        ehentaiCookie: String(formValues.ehentaiCookie ?? '').trim(),
        ehentaiLocalProxy: formValues.ehentaiLocalProxy ? 'true' : 'false',
      });
      toast.add({ type: 'success', title: 'E-Hentai 配置已保存' });
      onOpenChange(false);
      onSaved?.();
    } catch {
      // 请求层已经提示错误。
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      visible={open}
      title="E-Hentai 配置"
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
          ehentaiBaseUrl: savedSite,
          ehentaiUsername: values?.ehentaiUsername ?? '',
          ehentaiCookie: values?.ehentaiCookie ?? '',
          ehentaiLocalProxy: values?.ehentaiLocalProxy !== 'false',
        }}
        onSubmit={onSubmit}
      >
        <FormSelect
          field="ehentaiBaseUrl"
          label="站点"
          optionList={SITE_OPTIONS}
          extraText="默认使用主站 e-hentai.org；里站 exhentai.org 需要 Cookie 中包含有效的 igneous"
        />
        <FormInput
          field="ehentaiUsername"
          label="用户名"
          placeholder="用于在提供商卡片显示的名称（可选）"
          extraText="E-Hentai 主站不返回用户名，可手动填写用于标识"
          rules={[
            {
              type: 'string',
              max: 256,
              message: '用户名长度不能超过 256 个字符',
            },
          ]}
        />
        <FormTextArea
          field="ehentaiCookie"
          label="Cookie"
          rows={3}
          autosize={{ minRows: 2, maxRows: 5 }}
          placeholder="ipb_member_id=...; ipb_pass_hash=...; igneous=..."
          autoComplete="off"
          extraText={
            loadFailed
              ? '已有配置读取失败，请关闭后重试'
              : '从浏览器复制 E-Hentai 的 Cookie 请求头；里站还需有效的 igneous'
          }
          rules={[
            {
              type: 'string',
              max: 4096,
              message: 'Cookie 长度不能超过 4096 个字符',
            },
          ]}
        />
        <FormSwitch
          field="ehentaiLocalProxy"
          label="使用本机代理"
          extraText="开启后封面、预览图与漫画图片均由本服务端下载转发"
        />
        <Button
          htmlType="button"
          theme="outline"
          type="tertiary"
          loading={testing}
          disabled={!values || saving}
          onClick={() => void handleTest()}
        >
          测试连接
        </Button>
      </Form>
    </Modal>
  );
}
