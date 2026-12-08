/** 判断当前路径是否命中路径列表，支持 `/setting` 匹配其子路径。 */
export function matchPath(path: string, patterns: string[]): boolean {
  return patterns.some((pattern) =>
    pattern === '/'
      ? path === '/'
      : path === pattern || path.startsWith(`${pattern}/`)
  );
}

/** 从昵称或邮箱生成头像首字母。 */
export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);

  if (parts.length > 1) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }

  return Array.from(parts[0] ?? '')
    .slice(0, 2)
    .join('')
    .toUpperCase();
}
