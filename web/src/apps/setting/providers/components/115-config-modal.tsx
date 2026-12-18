import { useEffect, useRef, useState } from 'react';
import { Modal } from '@douyinfe/semi-ui';
import type { FormApi } from '@douyinfe/semi-ui/lib/es/form/interface';

import { Form, FormSwitch, FormTextArea } from '@/components/form';
import { toast } from '@/lib/toast';
import {
  getConfigValues,
  saveConfigValues,
  type ConfigValueKey,
  type ConfigValues,
} from '@/services/config';

const CONFIG_KEYS: ConfigValueKey[] = ['cookie115', 'proxy115'];

type ConfigFormValues = {
  cookie115: string;
  proxy115: boolean;
};

interface ConfigModal115Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved?: () => void;
}

export function ConfigModal115({
  open,
  onOpenChange,
  onSaved,
}: ConfigModal115Props) {
  const [values, setValues] = useState<Partial<ConfigValues> | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const formApiRef = useRef<FormApi | null>(null);

  useEffect(() => {
    if (!open) {
      setValues(null);
      setLoadFailed(false);
      setLoading(false);
      return;
    }

    let active = true;
    setValues(null);
    setLoadFailed(false);
    setLoading(true);

    getConfigValues(CONFIG_KEYS)
      .then((response) => {
        if (active) setValues(response.data.values);
      })
      .catch(() => {
        if (active) setLoadFailed(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [open]);

  const loaded = values !== null;

  const handleSubmit = async (formValues: ConfigFormValues) => {
    setSaving(true);
    try {
      await saveConfigValues({
        cookie115: String(formValues.cookie115 ?? '').trim(),
        proxy115: formValues.proxy115 ? 'true' : 'false',
      });
      toast.add({ type: 'success', title: '115 配置已保存' });
      onOpenChange(false);
      onSaved?.();
    } catch {
      // 请求层已提示错误。
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      visible={open}
      centered
      title="115 配置"
      okText="保存"
      confirmLoading={saving}
      okButtonProps={{ disabled: !loaded || saving }}
      cancelButtonProps={{ disabled: saving }}
      onOk={() => formApiRef.current?.submitForm()}
      onCancel={() => {
        if (!saving) onOpenChange(false);
      }}
      closeOnEsc={true}
    >
      <Form
        key={values ? 'loaded' : 'idle'}
        disabled={!loaded || saving}
        getFormApi={(api) => {
          formApiRef.current = api;
        }}
        initValues={{
          cookie115: values?.cookie115 ?? '',
          proxy115: values?.proxy115 === 'true',
        }}
        onSubmit={handleSubmit}
      >
        <FormTextArea
          field="cookie115"
          label="Cookie"
          rows={4}
          autosize={{ minRows: 3, maxRows: 6 }}
          placeholder={
            loaded ? '未配置' : loading ? '正在读取配置…' : undefined
          }
          extraText={
            loadFailed
              ? '已有配置读取失败，已禁用保存，请关闭后重试'
              : '115 网盘登录 Cookie，留空表示清除已有配置'
          }
        />
        <FormSwitch
          field="proxy115"
          label="启用 115 本地代理"
          extraText="开启后下载经本服务端转发，关闭则直接跳转 115"
        />
      </Form>
    </Modal>
  );
}
