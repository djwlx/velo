import { useRef, useState } from 'react';
import { Button, Modal } from '@douyinfe/semi-ui';
import type { FormApi } from '@douyinfe/semi-ui/lib/es/form/interface';

import { Form, FormInput, FormSwitch } from '@/components/form';
import { useConfigOnOpen } from '@/hooks/useConfigOnOpen';
import { toast } from '@/lib/toast';
import { saveConfigValues, type ConfigValues } from '@/services/config';
import { testMangaProvider } from '@/services/manga';

import { loadPicacgConfig } from '../../manga-config';

type PicacgFormValues = {
  picacgEmail: string;
  picacgPassword: string;
  picacgLocalProxy: boolean;
};

export function PicacgConfigModal({
  open,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved?: () => void;
}) {
  const { values } = useConfigOnOpen<ConfigValues>(loadPicacgConfig, open);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const formApiRef = useRef<FormApi | null>(null);

  const handleTest = async () => {
    if (testing) return;
    const formValues = formApiRef.current?.getValues() as
      | Partial<PicacgFormValues>
      | undefined;
    if (!formValues) return;
    setTesting(true);
    try {
      const result = await testMangaProvider('picacg', {
        email: String(formValues.picacgEmail ?? '').trim(),
        password: String(formValues.picacgPassword ?? ''),
      });
      const { available, message } = result.data;
      toast.add({
        type: available ? 'success' : 'error',
        title: available
          ? `PicACG 连接成功${message ? `：${message}` : ''}`
          : `PicACG 连接失败${message ? `：${message}` : ''}`,
      });
      if (available) onSaved?.();
    } catch {
      // 请求层已经提示错误。
    } finally {
      setTesting(false);
    }
  };

  const onSubmit = async (formValues: PicacgFormValues) => {
    setSaving(true);
    try {
      await saveConfigValues({
        picacgEmail: String(formValues.picacgEmail ?? '').trim(),
        picacgPassword: String(formValues.picacgPassword ?? ''),
        picacgLocalProxy: formValues.picacgLocalProxy ? 'true' : 'false',
      });
      toast.add({ type: 'success', title: 'PicACG 配置已保存' });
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
      title="PicACG 配置"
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
          picacgEmail: values?.picacgEmail ?? '',
          picacgPassword: values?.picacgPassword ?? '',
          picacgLocalProxy: values?.picacgLocalProxy !== 'false',
        }}
        onSubmit={onSubmit}
      >
        <FormInput
          field="picacgEmail"
          label="账号"
          placeholder="用户名或邮箱"
          extraText="PicACG 搜索和下载需要登录账号"
          rules={[
            {
              type: 'string',
              max: 256,
              message: '账号长度不能超过 256 个字符',
            },
          ]}
        />
        <FormInput
          mode="password"
          field="picacgPassword"
          label="密码"
          autoComplete="new-password"
          rules={[
            {
              type: 'string',
              max: 256,
              message: '密码长度不能超过 256 个字符',
            },
          ]}
        />
        <FormSwitch
          field="picacgLocalProxy"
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
