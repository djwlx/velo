import { serveStatic } from '@hono/node-server/serve-static';
import type { MiddlewareHandler } from 'hono';

export function webMiddleware(): MiddlewareHandler {
  const root = './public';
  const serveFile = serveStatic({ root });
  const serveIndex = serveStatic({ root, path: 'index.html' });

  const noop = () => Promise.resolve();

  return async (c, next) => {
    if (c.req.path.startsWith('/api')) return next();

    // 静态资源不存在时 serveStatic 会调用 next，这里传入空函数避免提前执行后续中间件。
    const fileResponse = await serveFile(c, noop);
    const response = fileResponse ?? (await serveIndex(c, noop));

    // 静态文件和 index.html 都不存在时，交给后续中间件处理。
    if (!response) return next();

    const contentType = response.headers.get('content-type') ?? '';
    response.headers.set(
      'Cache-Control',
      contentType.includes('text/html') ? 'no-cache' : 'public, max-age=31536000, immutable',
    );
    c.res = response;
  };
}
