import { Link, Redirect, useLocation, useSearchParams } from 'wouter';

import { Form, FormInput, FormSubmit } from '@/components/form';
import { Card } from '@douyinfe/semi-ui';
import { toast } from '@/lib/toast';
import { useUser } from '@/stores/user';

import type { AuthFormValues } from './types';

const INITIAL_VALUES: AuthFormValues = { email: '', password: '' };

export function AuthPage() {
  const [location, navigate] = useLocation();
  const [searchParams] = useSearchParams();
  const user = useUser((state) => state.user);
  const signIn = useUser((state) => state.signIn);
  const signUp = useUser((state) => state.signUp);
  const isRegister = location === '/register';
  const redirectParam = searchParams.get('redirect');
  const redirectTo =
    redirectParam &&
    redirectParam.startsWith('/') &&
    !redirectParam.startsWith('//')
      ? redirectParam
      : '/';
  const authSwitchHref = `${isRegister ? '/login' : '/register'}${
    redirectParam ? `?redirect=${encodeURIComponent(redirectParam)}` : ''
  }`;

  if (user) return <Redirect to={redirectTo} />;

  const onSubmit = async ({ email, password }: AuthFormValues) => {
    if (isRegister) await signUp(email, password);
    else await signIn(email, password);
    toast.add({
      type: 'success',
      title: isRegister ? '注册成功' : '登录成功',
    });
    navigate(redirectTo);
  };

  return (
    <main>
      <Card>
        <div>
          <h3>{isRegister ? '注册' : '登录'}</h3>
        </div>
        <div>
          <Form initValues={INITIAL_VALUES} onSubmit={onSubmit}>
            <FormInput
              field="email"
              label="邮箱"
              type="email"
              autoComplete="email"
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
              autoComplete={
                isRegister ? 'new-password' : 'current-password'
              }
              required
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
            <FormSubmit>{isRegister ? '注册' : '登录'}</FormSubmit>
          </Form>
        </div>
        <div>
          {isRegister ? '已有账号？' : '还没有账号？'}
          <Link href={authSwitchHref}>
            {isRegister ? '去登录' : '去注册'}
          </Link>
        </div>
      </Card>
    </main>
  );
}
