import type { ComponentProps } from 'react';
import { Form } from '@douyinfe/semi-ui/lib/es/form';

import { withRequiredRule } from './withRequiredRule';

export type FormTextAreaProps = ComponentProps<typeof Form.TextArea> & {
  required?: boolean;
};

export function FormTextArea({
  required,
  rules,
  ...props
}: FormTextAreaProps) {
  return <Form.TextArea {...props} rules={withRequiredRule(required, rules)} />;
}
