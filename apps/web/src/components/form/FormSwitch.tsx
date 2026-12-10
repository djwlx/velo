import type { ComponentProps } from 'react';
import { Form } from '@douyinfe/semi-ui/lib/es/form';

import { withRequiredRule } from './withRequiredRule';

export type FormSwitchProps = ComponentProps<typeof Form.Switch> & {
  required?: boolean;
};

export function FormSwitch({ required, rules, ...props }: FormSwitchProps) {
  return <Form.Switch {...props} rules={withRequiredRule(required, rules)} />;
}
