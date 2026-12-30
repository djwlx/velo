import { getUserPermissions } from './permission/service.js';
import type { AuthUser } from './user/service.js';
import { getActiveUser } from './user/repository.js';

export type AuthContext = {
  user: AuthUser;
  permissions: Set<string>;
};

const authContextCache = new Map<number, AuthContext>();

export function getAuthContext(userId: number): AuthContext | undefined {
  const cached = authContextCache.get(userId);
  if (cached) return cached;

  const user = getActiveUser(userId);
  if (!user) return undefined;

  const context: AuthContext = {
    user,
    permissions: getUserPermissions(userId),
  };
  authContextCache.set(userId, context);
  return context;
}

export function invalidateAuthContext(userId: number): void {
  authContextCache.delete(userId);
}

export function clearAuthContextCache(): void {
  authContextCache.clear();
}
