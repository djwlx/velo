import type { ComponentProps } from 'react';
import { Form } from '@douyinfe/semi-ui/lib/es/form';

import { withRequiredRule } from './withRequiredRule';

export type FormSelectProps = ComponentProps<typeof Form.Select> & {
  required?: boolean;
};

export function FormSelect({ required, rules, ...props }: FormSelectProps) {
  return <Form.Select {...props} rules={withRequiredRule(required, rules)} />;
}
