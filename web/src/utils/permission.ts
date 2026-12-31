export type PermissionRequirement = string | string[] | undefined;

function normalizePermission(required: PermissionRequirement): string[] {
  if (!required) return [];
  return Array.isArray(required) ? required : [required];
}

export function hasPermission(
  granted: string[],
  required: PermissionRequirement
): boolean {
  const list = normalizePermission(required);
  return list.every((code) => granted.includes(code));
}
