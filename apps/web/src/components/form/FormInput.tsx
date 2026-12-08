import type { ComponentProps } from 'react';
import { Form } from '@douyinfe/semi-ui/lib/es/form';

import { withRequiredRule } from './withRequiredRule';

export type FormInputProps = ComponentProps<typeof Form.Input> & {
  required?: boolean;
};

export function FormInput({ required, rules, ...props }: FormInputProps) {
  return <Form.Input {...props} rules={withRequiredRule(required, rules)} />;
}
