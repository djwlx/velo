import type { RuleItem } from '@douyinfe/semi-ui/lib/es/form/interface';

/** Prepend the required rule when `required` is true. */
export function withRequiredRule(
  required: boolean | undefined,
  rules: RuleItem[] | undefined,
): RuleItem[] | undefined {
  if (!required) return rules;
  return [{ required: true, message: '此字段为必填项' }, ...(rules ?? [])];
}
