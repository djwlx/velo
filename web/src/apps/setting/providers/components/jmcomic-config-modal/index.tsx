import { useRef, useState } from 'react';
import { Button, Modal } from '@douyinfe/semi-ui';
import type { FormApi } from '@douyinfe/semi-ui/lib/es/form/interface';

import { Form, FormInput, FormSwitch } from '@/components/form';
import { useConfigOnOpen } from '@/hooks/useConfigOnOpen';
import { toast } from '@/lib/toast';
import { saveConfigValues, type ConfigValues } from '@/services/config';
import { testMangaProvider } from '@/services/manga';

import { loadJmcomicConfig } from '../../manga-config';

type JmcomicFormValues = {
  jmcomicBaseUrl: string;
  jmcomicUsername: string;
  jmcomicPassword: string;
  jmcomicLocalProxy: boolean;
};

export function JmcomicConfigModal({
  open,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved?: () => void;
}) {
  const { values } = useConfigOnOpen<ConfigValues>(loadJmcomicConfig, open);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const formApiRef = useRef<FormApi | null>(null);

  const handleTest = async () => {
    if (testing) return;
    const formValues = formApiRef.current?.getValues() as
      | Partial<JmcomicFormValues>
      | undefined;
    if (!formValues) return;
    setTesting(true);
    try {
      const result = await testMangaProvider('jmcomic', {
        baseUrl: String(formValues.jmcomicBaseUrl ?? '')
          .trim()
          .replace(/\/+$/, ''),
        username: String(formValues.jmcomicUsername ?? '').trim(),
        password: String(formValues.jmcomicPassword ?? ''),
      });
      const { available, message } = result.data;
      toast.add({
        type: available ? 'success' : 'error',
        title: available
          ? `禁漫天堂连接成功${message ? `：${message}` : ''}`
          : `禁漫天堂连接失败${message ? `：${message}` : ''}`,
      });
    } catch {
      // 请求层已经提示错误。
    } finally {
      setTesting(false);
    }
  };

  const onSubmit = async (formValues: JmcomicFormValues) => {
    setSaving(true);
    try {
      await saveConfigValues({
        jmcomicBaseUrl: String(formValues.jmcomicBaseUrl ?? '')
          .trim()
          .replace(/\/+$/, ''),
        jmcomicUsername: String(formValues.jmcomicUsername ?? '').trim(),
        jmcomicPassword: String(formValues.jmcomicPassword ?? ''),
        jmcomicLocalProxy: formValues.jmcomicLocalProxy ? 'true' : 'false',
      });
      toast.add({ type: 'success', title: '禁漫天堂配置已保存' });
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
      title="禁漫天堂配置"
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
          jmcomicBaseUrl: values?.jmcomicBaseUrl ?? '',
          jmcomicUsername: values?.jmcomicUsername ?? '',
          jmcomicPassword: values?.jmcomicPassword ?? '',
          jmcomicLocalProxy: values?.jmcomicLocalProxy !== 'false',
        }}
        onSubmit={onSubmit}
      >
        <FormInput
          field="jmcomicBaseUrl"
          label="站点地址"
          placeholder="留空自动选择可用线路"
          extraText="可留空，自动从线路列表选择；也可以手动填写 https://www.cdnbtd.net"
          rules={[
            {
              pattern: /^$|^https?:\/\/[^\s]+$/i,
              message: '请输入 http:// 或 https:// 开头的地址',
            },
          ]}
        />
        <FormInput
          field="jmcomicUsername"
          label="账号"
          placeholder="禁漫天堂账号（可选，留空为游客访问）"
          extraText="填写后会自动登录并保存会话；不填也可以搜索和访问公开内容"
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
          field="jmcomicPassword"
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
          field="jmcomicLocalProxy"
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
