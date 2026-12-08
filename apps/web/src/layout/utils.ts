/** 判断当前路径是否命中路径列表，支持 `/setting` 匹配其子路径。 */
export function matchPath(path: string, patterns: string[]): boolean {
  return patterns.some((pattern) =>
    pattern === '/'
      ? path === '/'
      : path === pattern || path.startsWith(`${pattern}/`)
  );
}
