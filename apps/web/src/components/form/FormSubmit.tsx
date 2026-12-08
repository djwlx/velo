import type { ComponentProps, ReactNode } from 'react';
import Button from '@douyinfe/semi-ui/lib/es/button';

export type FormSubmitProps = NonNullable<ComponentProps<typeof Button>>;

export function FormSubmit({
  children = '保存',
  theme = 'solid',
  type = 'primary',
  ...props
}: FormSubmitProps & { children?: ReactNode }) {
  return (
    <Button htmlType="submit" theme={theme} type={type} {...props}>
      {children}
    </Button>
  );
}
