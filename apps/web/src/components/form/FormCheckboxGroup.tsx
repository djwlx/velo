import type { ComponentProps } from 'react';
import { Form } from '@douyinfe/semi-ui/lib/es/form';

import { withRequiredRule } from './withRequiredRule';

export type FormCheckboxGroupProps = ComponentProps<
  typeof Form.CheckboxGroup
> & {
  required?: boolean;
};

export function FormCheckboxGroup({
  required,
  rules,
  ...props
}: FormCheckboxGroupProps) {
  return (
    <Form.CheckboxGroup {...props} rules={withRequiredRule(required, rules)} />
  );
}
