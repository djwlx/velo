import { useEffect, useState, type FormEvent } from 'react';
import { Checkbox, Input, Modal } from '@douyinfe/semi-ui';

import { Button } from '@douyinfe/semi-ui';
import { toast } from '@/lib/toast';
import type { AccountProvider, AccountView } from '@/services/accounts';
import { saveAccount } from '@/services/accounts';

type FieldValue = string | boolean;
type FormValues = Record<string, FieldValue>;

interface AccountConfigDialogProps {
  provider: AccountProvider | null;
  account?: AccountView;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => Promise<unknown>;
}

function createFormValues(
  provider: AccountProvider,
  account: AccountView | undefined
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

export function AccountConfigDialog({
  provider,
  account,
  open,
  onOpenChange,
  onSaved,
}: AccountConfigDialogProps) {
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
      await saveAccount(provider.id, config);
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
        account?.configured
          ? `设置 ${provider.name}`
          : `添加 ${provider.name}`
      }
      onCancel={() => onOpenChange(false)}
      footer={null}
    >
      <p style={{ margin: '0 0 16px', fontSize: 14, color: 'var(--semi-color-text-2)' }}>{provider.description}</p>

      <form
        style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
        onSubmit={(event) => void handleSubmit(event)}
      >
        {provider.fields.map((field) => {
          const configuredSecret =
            field.secret && account?.configuredFields.includes(field.key);

          if (field.type === 'boolean') {
            return (
              <div key={field.key} style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                <Checkbox
                  checked={Boolean(values[field.key])}
                  onChange={(event) =>
                    updateValue(field.key, Boolean(event.target.checked))
                  }
                />
                <span style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
                  <span style={{ fontSize: 14, fontWeight: 500, color: 'var(--semi-color-text-0)' }}>{field.label}</span>
                  {field.description ? (
                    <span style={{ fontSize: 12, color: 'var(--semi-color-text-2)' }}>
                      {field.description}
                    </span>
                  ) : null}
                </span>
              </div>
            );
          }

          return (
            <div key={field.key} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <label
                htmlFor={`account-field-${field.key}`}
                style={{ fontSize: 14, fontWeight: 500, color: 'var(--semi-color-text-0)' }}
              >
                {field.label}
                {field.required ? (
                  <span style={{ color: 'var(--semi-color-danger)' }}> *</span>
                ) : null}
              </label>
              <Input
                id={`account-field-${field.key}`}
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
                <p style={{ margin: 0, fontSize: 12, color: 'var(--semi-color-text-2)' }}>{field.description}</p>
              ) : null}
            </div>
          );
        })}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
          <Button
            htmlType="button"
            theme="outline" type="tertiary"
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
