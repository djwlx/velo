import { useState } from 'react';
import { Link, Redirect, useLocation, useSearchParams } from 'wouter';

import { Form, FormInput, FormSubmit } from '@/components/form';
import Card from '@douyinfe/semi-ui/lib/es/card';
import { toast } from '@/lib/toast';
import { useUser } from '@/stores/user';

import type { AuthFormValues } from './types';
import styles from './index.module.scss';

const INITIAL_VALUES: AuthFormValues = { email: '', password: '' };

export function AuthPage() {
  const [location, navigate] = useLocation();
  const [searchParams] = useSearchParams();
  const user = useUser((state) => state.user);
  const signIn = useUser((state) => state.signIn);
  const signUp = useUser((state) => state.signUp);
  const [submitting, setSubmitting] = useState(false);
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
    if (submitting) return;

    setSubmitting(true);
    try {
      if (isRegister) await signUp(email, password);
      else await signIn(email, password);
      toast.add({
        type: 'success',
        title: isRegister ? '注册成功' : '登录成功',
      });
      navigate(redirectTo);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className={styles.page}>
      <div className={styles.brand}>
        <img
          src="/logo.svg"
          alt=""
          aria-hidden="true"
          className={styles.logo}
        />
        <span className={styles.brandName}>Velo</span>
      </div>

      <Card shadows="always" className={styles.card}>
        <div className={styles.header}>
          <h1 className={styles.title}>
            {isRegister ? '创建账号' : '欢迎回来'}
          </h1>
        </div>

        <Form
          className={styles.form}
          initValues={INITIAL_VALUES}
          onSubmit={onSubmit}
        >
          <FormInput
            field="email"
            label="邮箱"
            type="email"
            size="large"
            autoComplete="email"
            placeholder="you@example.com"
            autoFocus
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
            size="large"
            autoComplete={isRegister ? 'new-password' : 'current-password'}
            placeholder="请输入密码"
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
          <FormSubmit
            block
            size="large"
            loading={submitting}
            className={styles.submit}
          >
            {isRegister ? '注册' : '登录'}
          </FormSubmit>
        </Form>

        <p className={styles.switch}>
          {isRegister ? '已有账号？' : '还没有账号？'}
          <Link href={authSwitchHref} className={styles.switchLink}>
            {isRegister ? '去登录' : '去注册'}
          </Link>
        </p>
      </Card>
    </main>
  );
}
