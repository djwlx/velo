export const ADMIN_ROLE = 'admin';

export interface RoleFormValues {
  code: string;
  name: string;
  permissionCodes: string[];
}
