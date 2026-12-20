import { ErrorCode } from '@velo/shared';
import type { Handler } from 'hono';

import { ADMIN_ROLE, ALL_PERMISSIONS, PERMISSIONS } from '../../../config/permissions.js';
import { fail, success } from '../../../utils/response.js';
import { getUserRoleCodes, getUserRolePermissionCodes } from './repository.js';

export const getUserPermissions = (userId: number): Set<string> => {
  const roleCodes = getUserRoleCodes(userId);
  if (roleCodes.includes(ADMIN_ROLE)) {
    return new Set([ADMIN_ROLE, ...ALL_PERMISSIONS]);
  }
  const allowed = new Set<string>(ALL_PERMISSIONS);
  return new Set(getUserRolePermissionCodes(userId).filter((code) => allowed.has(code)));
};

export const hasPermission = (userId: number, permissionCode: string): boolean => {
  const permissions = getUserPermissions(userId);
  return permissions.has(ADMIN_ROLE) || permissions.has(permissionCode);
};

export const listPermissionsHandler: Handler = (c) => c.json(success({ list: PERMISSIONS }));

export const getPermissionHandler: Handler = (c) => {
  const code = c.req.param('code');
  const permission = PERMISSIONS.find((item) => item.code === code);
  if (!permission) return c.json(fail('permissionNotFound', ErrorCode.ResourceNotFound), 404);
  return c.json(success({ permission }));
};
