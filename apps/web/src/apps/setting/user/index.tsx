import { Card } from '@douyinfe/semi-ui';

import { Form, FormAvatar, FormInput, FormSubmit } from '@/components/form';
import { withAuth } from '@/components/permission';
import { toast } from '@/lib/toast';
import { uploadFile } from '@/services/file';
import { updateMe } from '@/services/user';
import { useUser } from '@/stores/user';

import type { UserFormValues } from './types';

function UserInfo() {
  
  const user = useUser((state) => state.user);
  const setUser = useUser((state) => state.setUser);

  if (!user) return null;

  const onSubmit = async (values: UserFormValues) => {
    const response = await updateMe({
      nickname: values.nickname,
      avatar: values.avatar ?? '',
    });
    setUser(response.data.user);
    toast.add({ type: 'success', title: '保存成功' });
  };

  return (
    <main>
      <Card title="用户信息" >
        <Form
          initValues={{
            email: user.email,
            nickname: user.nickname,
            avatar: user.avatar ?? '',
          }}
          onSubmit={onSubmit}
        >
          <FormAvatar
            field="avatar"
            label="头像"
            fallbackText={user.nickname || user.email || '头像'}
            onUpload={async (file) => (await uploadFile(file)).data.downloadUrl}
            onUploadError={() => {
              // The request layer displays upload errors.
            }}
          />
          <FormInput field="email" label="邮箱" type="email" readOnly />
          <FormInput
            field="nickname"
            label="昵称"
            autoComplete="nickname"
            required
            rules={[
              {
                type: 'string',
                max: 32,
                message: '昵称长度不能超过 32 个字符',
              },
            ]}
          />
          <div>
            <FormSubmit />
          </div>
        </Form>
      </Card>
    </main>
  );
}

export default withAuth(UserInfo);
