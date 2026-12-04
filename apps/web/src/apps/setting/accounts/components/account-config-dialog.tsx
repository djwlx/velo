import { useEffect, useState, type FormEvent } from 'react';
import { LoaderCircle } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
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
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {account?.configured
              ? `设置 ${provider.name}`
              : `添加 ${provider.name}`}
          </DialogTitle>
          <DialogDescription>{provider.description}</DialogDescription>
        </DialogHeader>

        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => void handleSubmit(event)}
        >
          {provider.fields.map((field) => {
            const configuredSecret =
              field.secret && account?.configuredFields.includes(field.key);

            if (field.type === 'boolean') {
              return (
                <label
                  key={field.key}
                  className="flex items-start gap-3 rounded-lg border p-3"
                >
                  <Checkbox
                    checked={Boolean(values[field.key])}
                    onCheckedChange={(checked) =>
                      updateValue(field.key, Boolean(checked))
                    }
                  />
                  <span className="flex min-w-0 flex-col gap-1">
                    <span className="text-sm font-medium">{field.label}</span>
                    {field.description ? (
                      <span className="text-xs text-muted-foreground">
                        {field.description}
                      </span>
                    ) : null}
                  </span>
                </label>
              );
            }

            return (
              <div key={field.key} className="flex flex-col gap-1.5">
                <label
                  className="text-sm font-medium"
                  htmlFor={`account-field-${field.key}`}
                >
                  {field.label}
                  {field.required ? (
                    <span className="text-destructive"> *</span>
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
                    configuredSecret
                      ? '已配置，留空保持不变'
                      : field.placeholder
                  }
                  onChange={(event) =>
                    updateValue(field.key, event.target.value)
                  }
                  required={field.required && !configuredSecret}
                />
                {field.description ? (
                  <p className="text-xs text-muted-foreground">
                    {field.description}
                  </p>
                ) : null}
              </div>
            );
          })}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={saving}
            >
              取消
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? (
                <LoaderCircle
                  className="animate-spin"
                  data-icon="inline-start"
                />
              ) : null}
              保存
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
