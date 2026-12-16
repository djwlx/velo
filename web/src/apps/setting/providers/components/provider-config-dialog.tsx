import { useEffect, useState, type FormEvent } from 'react';
import Button from '@douyinfe/semi-ui/lib/es/button';
import Checkbox from '@douyinfe/semi-ui/lib/es/checkbox';
import Input from '@douyinfe/semi-ui/lib/es/input';
import Modal from '@douyinfe/semi-ui/lib/es/modal';
import { toast } from '@/lib/toast';
import type { ProviderDefinition, ProviderView } from '@/services/providers';
import { saveProvider } from '@/services/providers';

import styles from './provider-config-dialog.module.scss';

type FieldValue = string | boolean;
type FormValues = Record<string, FieldValue>;

interface ProviderConfigDialogProps {
  provider: ProviderDefinition | null;
  account?: ProviderView;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => Promise<unknown>;
}

function createFormValues(
  provider: ProviderDefinition,
  account: ProviderView | undefined
): FormValues {
  const values: FormValues = {};
  for (const field of provider.fields) {
    if (field.type === 'boolean') {
      values[field.key] = Boolean(
        account?.config[field.key] ?? field.default ?? false
      );
    } else {
      values[field.key] = String(
        account?.config[field.key] ?? field.default ?? ''
      );
    }
  }
  return values;
}

export function ProviderConfigDialog({
  provider,
  account,
  open,
  onOpenChange,
  onSaved,
}: ProviderConfigDialogProps) {
  const [values, setValues] = useState<FormValues>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!provider) {
      setValues({});
      return;
    }
    setValues(createFormValues(provider, account));
    setSaving(false);
  }, [account, open, provider]);

  if (!provider) return null;

  const updateValue = (key: string, value: FieldValue) => {
    setValues((current) => ({ ...current, [key]: value }));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const config: Record<string, unknown> = {};
    for (const field of provider.fields) {
      if (field.type === 'boolean') {
        config[field.key] = Boolean(values[field.key]);
        continue;
      }

      const raw = String(values[field.key] ?? '').trim();
      if (field.secret && !raw) continue;
      if (field.type === 'number') {
        if (!raw) continue;
        const value = Number(raw);
        if (!Number.isFinite(value)) {
          toast.add({ type: 'error', title: `${field.label} 必须是数字` });
          return;
        }
        config[field.key] = value;
        continue;
      }

      if (field.required && !raw) {
        toast.add({ type: 'error', title: `请填写 ${field.label}` });
        return;
      }
      config[field.key] = raw;
    }

    setSaving(true);
    try {
      await saveProvider(provider.id, config);
      toast.add({ type: 'success', title: `${provider.name} 配置已保存` });
      onOpenChange(false);
      await onSaved();
    } catch {
      // The request layer displays the error.
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      visible={open}
      centered
      width={520}
      title={
        account?.configured ? `设置 ${provider.name}` : `添加 ${provider.name}`
      }
      onCancel={() => onOpenChange(false)}
      footer={null}
    >
      <p className={styles.description}>{provider.description}</p>

      <form
        className={styles.form}
        onSubmit={(event) => void handleSubmit(event)}
      >
        {provider.fields.map((field) => {
          const configuredSecret =
            field.secret && account?.configuredFields.includes(field.key);

          if (field.type === 'boolean') {
            return (
              <div key={field.key} className={styles.booleanField}>
                <Checkbox
                  checked={Boolean(values[field.key])}
                  onChange={(event) =>
                    updateValue(field.key, Boolean(event.target.checked))
                  }
                />
                <span className={styles.booleanText}>
                  <span className={styles.label}>{field.label}</span>
                  {field.description ? (
                    <span className={styles.descriptionSmall}>
                      {field.description}
                    </span>
                  ) : null}
                </span>
              </div>
            );
          }

          return (
            <div key={field.key} className={styles.field}>
              <label
                htmlFor={`provider-field-${field.key}`}
                className={styles.label}
              >
                {field.label}
                {field.required ? (
                  <span className={styles.required}> *</span>
                ) : null}
              </label>
              <Input
                id={`provider-field-${field.key}`}
                type={
                  field.type === 'password'
                    ? 'password'
                    : field.type === 'number'
                      ? 'number'
                      : 'text'
                }
                value={String(values[field.key] ?? '')}
                placeholder={
                  configuredSecret ? '已配置，留空保持不变' : field.placeholder
                }
                onChange={(value) => updateValue(field.key, value)}
              />
              {field.description ? (
                <p className={styles.fieldHint}>{field.description}</p>
              ) : null}
            </div>
          );
        })}

        <div className={styles.actions}>
          <Button
            htmlType="button"
            theme="outline"
            type="tertiary"
            onClick={() => onOpenChange(false)}
            disabled={saving}
          >
            取消
          </Button>
          <Button htmlType="submit" disabled={saving} loading={saving}>
            保存
          </Button>
        </div>
      </form>
    </Modal>
  );
}
