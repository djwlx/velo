import Button from '@douyinfe/semi-ui/lib/es/button';
import Modal from '@douyinfe/semi-ui/lib/es/modal';
import { useCallback } from 'react';

import {
  Form,
  FormCheckboxGroup,
  FormInput,
  FormSelect,
  FormSubmit,
} from '@/components/form';
import { toast } from '@/lib/toast';
import { useRequestQuery } from '@/hooks/useRequestQuery';
import type { RoleDetail } from '@/services/role/types';
import { createUser, getUser, updateUser } from '@/services/user';
import type { UpdateUserPayload } from '@/services/user/types';

import type { UserFormValues } from '../types';

import styles from './UserFormDialog.module.scss';

const STATUS_OPTIONS = [
  { label: '启用', value: 'active' },
  { label: '禁用', value: 'disabled' },
];

const avatarValidator = (value: unknown) => {
  const avatar = String(value ?? '').trim();
  if (avatar.length > 2048) return '头像地址不能超过 2048 个字符';
  if (avatar && !/^(https?:\/\/|\/api\/files\/\d+$)/.test(avatar)) {
    return '请输入有效的头像链接';
  }
  return '';
};

const optionalPasswordValidator = (value: unknown) => {
  const password = String(value ?? '');
  if (password === '') return '';
  return password.length >= 4 && password.length <= 256
    ? ''
    : '密码长度需要在 4 到 256 个字符之间';
};

interface UserFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: number | null;
  roles: RoleDetail[];
  onSaved: () => void;
}

export function UserFormDialog({
  open,
  onOpenChange,
  userId,
  roles,
  onSaved,
}: UserFormDialogProps) {
  const isEdit = userId !== null;
  const fetchUser = useCallback(() => getUser(userId as number), [userId]);
  const { data, loading } = useRequestQuery(fetchUser, {
    enabled: open && isEdit,
  });
  const user = data?.data.user;

  const onSubmit = async (values: UserFormValues) => {
    if (isEdit && userId !== null) {
      const payload: UpdateUserPayload = {
        nickname: values.nickname,
        avatar: values.avatar ?? '',
        status: values.status,
        roleIds: values.roleIds ?? [],
      };
      if (values.password) payload.password = values.password;
      await updateUser(userId, payload);
      toast.add({ type: 'success', title: '保存成功' });
    } else {
      await createUser({
        email: values.email,
        password: values.password,
        nickname: values.nickname,
        avatar: values.avatar ?? '',
        status: values.status,
        roleIds: values.roleIds ?? [],
      });
      toast.add({ type: 'success', title: '创建成功' });
    }
    onSaved();
    onOpenChange(false);
  };

  return (
    <Modal
      visible={open}
      centered
      width={520}
      title={isEdit ? '编辑用户' : '新增用户'}
      onCancel={() => onOpenChange(false)}
      footer={null}
    >
      <Form
        key={`${userId ?? 'new'}-${open}-${data ? 'loaded' : 'empty'}`}
        initValues={{
          email: user?.email ?? '',
          password: '',
          nickname: user?.nickname ?? '',
          avatar: user?.avatar ?? '',
          status: user?.status ?? 'active',
          roleIds: user?.roleIds ?? [],
        }}
        onSubmit={onSubmit}
      >
        <FormInput
          field="email"
          label="邮箱"
          type="email"
          autoComplete="off"
          disabled={isEdit}
          required
          rules={[
            { type: 'email', message: '请输入有效的邮箱' },
            {
              type: 'string',
              max: 320,
              message: '邮箱长度不能超过 320 个字符',
            },
          ]}
        />
        <FormInput
          field="password"
          label="密码"
          type="password"
          autoComplete="new-password"
          placeholder={isEdit ? '留空则不修改' : undefined}
          required={!isEdit}
          validator={isEdit ? optionalPasswordValidator : undefined}
          rules={[
            {
              type: 'string',
              min: 4,
              message: '密码长度需要在 4 到 256 个字符之间',
            },
            {
              type: 'string',
              max: 256,
              message: '密码长度需要在 4 到 256 个字符之间',
            },
          ]}
        />
        <FormInput
          field="nickname"
          label="昵称"
          autoComplete="off"
          required
          rules={[
            {
              type: 'string',
              max: 32,
              message: '昵称长度不能超过 32 个字符',
            },
          ]}
        />
        <FormInput
          field="avatar"
          label="头像链接"
          placeholder="https://"
          validator={avatarValidator}
        />
        <FormSelect
          field="status"
          label="状态"
          optionList={STATUS_OPTIONS}
          required
        />
        <FormCheckboxGroup
          field="roleIds"
          label="角色"
          direction="vertical"
          options={roles.map((role) => ({
            value: role.id,
            label: `${role.name} (${role.code})`,
          }))}
        />
        <div className={styles.actions}>
          <Button
            htmlType="button"
            theme="outline"
            type="tertiary"
            onClick={() => onOpenChange(false)}
          >
            取消
          </Button>
          <FormSubmit disabled={loading} />
        </div>
      </Form>
    </Modal>
  );
}
