import { Form, FormAvatar, FormInput, FormSubmit } from '@/components/form';
import { withAuth } from '@/components/permission';
import { Loading } from '@/components/states/Loading';
import { Card } from '@douyinfe/semi-ui';
import { toast } from '@/lib/toast';
import { useRequestQuery } from '@/hooks/useRequestQuery';
import { uploadFile } from '@/services/file';
import { getCurrentUser, updateMe } from '@/services/user';
import { useUser } from '@/stores/user';

import type { UserFormValues } from './types';

function UserInfo() {
  const { data, loading } = useRequestQuery(getCurrentUser);
  const setUser = useUser((state) => state.setUser);
  const user = data?.data.user;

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
      <Card>
        <div>
          <h3>用户信息</h3>
        </div>
        <div>
          {loading || !user ? (
            <Loading />
          ) : (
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
                onUpload={async (file) =>
                  (await uploadFile(file)).data.downloadUrl
                }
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
          )}
        </div>
      </Card>
    </main>
  );
}

export default withAuth(UserInfo);
