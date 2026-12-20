import { eq } from 'drizzle-orm';

import { db } from '../../../libs/db/index.js';
import { rolePermissions, roles, userRoles } from '../role/schema.js';

export const getUserRoleCodes = (userId: number): string[] =>
  db
    .select({ code: roles.code })
    .from(userRoles)
    .innerJoin(roles, eq(roles.id, userRoles.roleId))
    .where(eq(userRoles.userId, userId))
    .all()
    .map(({ code }) => code);

export const getUserRolePermissionCodes = (userId: number): string[] =>
  db
    .select({ permissionCode: rolePermissions.permissionCode })
    .from(userRoles)
    .innerJoin(rolePermissions, eq(rolePermissions.roleId, userRoles.roleId))
    .where(eq(userRoles.userId, userId))
    .all()
    .map(({ permissionCode }) => permissionCode);
