import { useEffect, useRef, useState } from 'react';
import { Button, Modal } from '@douyinfe/semi-ui';
import type { FormApi } from '@douyinfe/semi-ui/lib/es/form/interface';

import { Form, FormInput, FormSelect } from '@/components/form';
import { useRequestQuery } from '@/hooks/useRequestQuery';
import { toast } from '@/lib/toast';
import { getAiModels, testAiConnection } from '@/services/ai';
import { saveConfigValues } from '@/services/config';

import { loadAiConfig } from '../ai-config';
import styles from './ai-config-modal.module.scss';

type AiConfigFormValues = {
  aiBaseUrl: string;
  aiApiKey: string;
  aiModel: string;
};

export function AiConfigModal({
  open,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved?: () => void;
}) {
  const { data, refetch } = useRequestQuery(loadAiConfig);
  const values = data?.data.values;
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [queryingModels, setQueryingModels] = useState(false);
  const [modelOptions, setModelOptions] = useState<
    Array<{ label: string; value: string }>
  >([]);
  const formApiRef = useRef<FormApi | null>(null);

  useEffect(() => {
    const savedModel = values?.aiModel?.trim();
    setModelOptions(
      savedModel ? [{ label: savedModel, value: savedModel }] : []
    );
  }, [values?.aiModel]);

  const handleQueryModels = async () => {
    if (queryingModels) return;
    const formValues = formApiRef.current?.getValues() as
      | Partial<AiConfigFormValues>
      | undefined;
    if (!formValues) return;
    setQueryingModels(true);
    try {
      const result = await getAiModels({
        baseUrl: String(formValues.aiBaseUrl ?? '').trim(),
        apiKey: String(formValues.aiApiKey ?? '').trim(),
      });
      if (!result.data.connected) {
        toast.add({
          type: 'error',
          title: `获取模型失败：${result.data.error ?? '未知错误'}`,
        });
        return;
      }
      const currentModel = String(
        formApiRef.current?.getValue('aiModel') ?? ''
      ).trim();
      const models = result.data.models;
      const options =
        currentModel && !models.includes(currentModel)
          ? [currentModel, ...models]
          : models;
      setModelOptions(options.map((model) => ({ label: model, value: model })));
      if (models.length) {
        toast.add({
          type: 'success',
          title: `已获取 ${models.length} 个模型`,
        });
      } else {
        toast.add({ type: 'warning', title: '接口未返回模型列表' });
      }
    } catch {
      // 请求层已经提示错误。
    } finally {
      setQueryingModels(false);
    }
  };

  const handleTestConnection = async () => {
    if (testing) return;
    const formValues = formApiRef.current?.getValues() as
      | Partial<AiConfigFormValues>
      | undefined;
    if (!formValues) return;
    setTesting(true);
    try {
      const result = await testAiConnection({
        baseUrl: String(formValues.aiBaseUrl ?? '').trim(),
        apiKey: String(formValues.aiApiKey ?? '').trim(),
        model: String(formValues.aiModel ?? '').trim(),
      });
      if (result.data.connected) {
        toast.add({
          type: 'success',
          title: `AI 连接成功，延迟 ${result.data.latencyMs}ms`,
        });
      } else {
        toast.add({
          type: 'error',
          title: `AI 连接失败：${result.data.error ?? '未知错误'}`,
        });
      }
    } catch {
      // 请求层已经提示错误。
    } finally {
      setTesting(false);
    }
  };

  const onSubmit = async (formValues: AiConfigFormValues) => {
    setSaving(true);
    try {
      await saveConfigValues({
        aiBaseUrl: String(formValues.aiBaseUrl ?? '')
          .trim()
          .replace(/\/+$/, ''),
        aiApiKey: String(formValues.aiApiKey ?? '').trim(),
        aiModel: String(formValues.aiModel ?? '').trim(),
      });
      toast.add({ type: 'success', title: 'AI 配置已保存' });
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
      title="AI 管理"
      centered
      okText="保存"
      cancelText="取消"
      confirmLoading={saving}
      okButtonProps={{
        disabled: !values || saving || testing || queryingModels,
      }}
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
          aiBaseUrl: values?.aiBaseUrl ?? '',
          aiApiKey: values?.aiApiKey ?? '',
          aiModel: values?.aiModel ?? '',
        }}
        onSubmit={onSubmit}
      >
        <FormInput
          field="aiBaseUrl"
          label="API 地址"
          required
          placeholder="https://api.openai.com/v1"
          rules={[
            {
              type: 'string',
              max: 2048,
              message: 'API 地址长度不能超过 2048 个字符',
            },
            {
              pattern: /^https?:\/\/[^\s]+$/i,
              message: '请输入 http:// 或 https:// 开头的地址',
            },
          ]}
        />
        <FormInput
          field="aiApiKey"
          label="API Key"
          type="password"
          autoComplete="new-password"
          placeholder="sk-..."
          rules={[
            {
              type: 'string',
              max: 4096,
              message: 'API Key 长度不能超过 4096 个字符',
            },
          ]}
        />
        <FormSelect
          field="aiModel"
          label="模型"
          required
          filter
          loading={queryingModels}
          optionList={modelOptions}
          placeholder="请先查询模型后选择"
          emptyContent="暂无模型，请点击下方查询"
        />
        <div className={styles.actions}>
          <Button
            htmlType="button"
            theme="outline"
            type="tertiary"
            loading={queryingModels}
            disabled={!values || saving || testing}
            onClick={() => void handleQueryModels()}
          >
            查询模型
          </Button>
          <Button
            htmlType="button"
            theme="outline"
            type="tertiary"
            loading={testing}
            disabled={!values || saving || queryingModels}
            onClick={() => void handleTestConnection()}
          >
            测试连接
          </Button>
        </div>
      </Form>
    </Modal>
  );
}
