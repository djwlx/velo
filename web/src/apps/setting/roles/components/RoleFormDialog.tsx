import { useRef, useState } from 'react';
import { Modal } from '@douyinfe/semi-ui';
import type { FormApi } from '@douyinfe/semi-ui/lib/es/form/interface';

import { Form, FormCheckboxGroup, FormInput } from '@/components/form';
import { toast } from '@/lib/toast';
import type { PermissionInfo } from '@/services/permission/types';
import { createRole, updateRole } from '@/services/role';
import type { RoleDetail, UpdateRolePayload } from '@/services/role/types';

import { ADMIN_ROLE, type RoleFormValues } from '../types';

interface RoleFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  role: RoleDetail | null;
  permissions: PermissionInfo[];
  onSaved: () => void;
}

export function RoleFormDialog({
  open,
  onOpenChange,
  role,
  permissions,
  onSaved,
}: RoleFormDialogProps) {
  const isEdit = role !== null;
  const isAdmin = role?.code === ADMIN_ROLE;
  const [saving, setSaving] = useState(false);
  const formApiRef = useRef<FormApi | null>(null);

  const onSubmit = async (values: RoleFormValues) => {
    setSaving(true);
    try {
      if (isEdit && role) {
        const payload: UpdateRolePayload = {
          name: values.name,
          permissionCodes: values.permissionCodes ?? [],
        };
        await updateRole(role.id, payload);
        toast.add({ type: 'success', title: '保存成功' });
      } else {
        await createRole({
          code: values.code,
          name: values.name,
          permissionCodes: values.permissionCodes ?? [],
        });
        toast.add({ type: 'success', title: '创建成功' });
      }
      onSaved();
      onOpenChange(false);
    } catch {
      // 请求层已经提示错误。
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      visible={open}
      centered
      width={480}
      title={isEdit ? '编辑角色' : '新增角色'}
      okText={isEdit ? '保存' : '创建'}
      cancelText="取消"
      confirmLoading={saving}
      okButtonProps={{ disabled: saving }}
      cancelButtonProps={{ disabled: saving }}
      onOk={() => formApiRef.current?.submitForm()}
      onCancel={() => {
        if (!saving) onOpenChange(false);
      }}
    >
      <Form
        key={`${role?.id ?? 'new'}-${open}`}
        disabled={saving}
        getFormApi={(api) => {
          formApiRef.current = api;
        }}
        initValues={{
          code: role?.code ?? '',
          name: role?.name ?? '',
          permissionCodes: isAdmin
            ? permissions.map((item) => item.code)
            : (role?.permissionCodes ?? []),
        }}
        onSubmit={onSubmit}
      >
        <FormInput
          field="code"
          label="角色标识"
          autoComplete="off"
          disabled={isEdit}
          required
          stopValidateWithError
          rules={[
            {
              type: 'string',
              max: 32,
              message: '角色标识不能超过 32 个字符',
            },
            {
              pattern: /^[a-z0-9][a-z0-9_-]*$/i,
              message: '只能包含字母、数字、下划线和连字符',
            },
          ]}
        />
        <FormInput
          field="name"
          label="角色名称"
          autoComplete="off"
          disabled={isAdmin}
          required
          rules={[
            {
              type: 'string',
              max: 64,
              message: '角色名称不能超过 64 个字符',
            },
          ]}
        />
        <FormCheckboxGroup
          field="permissionCodes"
          label="权限"
          direction="vertical"
          options={permissions.map((permission) => ({
            value: permission.code,
            label: `${permission.name} (${permission.code})`,
            disabled: isAdmin,
          }))}
        />
      </Form>
    </Modal>
  );
}
