import net from 'node:net';
import tls from 'node:tls';

export type MailConnectionResult =
  | {
      connected: true;
      latencyMs: number;
      greeting: string;
    }
  | {
      connected: false;
      latencyMs: number;
      error: string;
    };

const CONNECTION_TIMEOUT_MS = 8_000;

export function testMailConnection(options: {
  host: string;
  port: number;
  secure: boolean;
}): Promise<MailConnectionResult> {
  return new Promise((resolve) => {
    const startedAt = Date.now();
    let settled = false;
    let buffer = '';
    const finish = (result: MailConnectionResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.destroy();
      resolve(result);
    };
    const fail = (error: string) =>
      finish({
        connected: false,
        latencyMs: Date.now() - startedAt,
        error,
      });

    const socket = options.secure
      ? tls.connect({
          host: options.host,
          port: options.port,
          rejectUnauthorized: true,
          ...(net.isIP(options.host) ? {} : { servername: options.host }),
        })
      : net.connect({ host: options.host, port: options.port });

    const timer = setTimeout(() => {
      fail('连接超时');
    }, CONNECTION_TIMEOUT_MS);

    socket.setEncoding('utf8');
    socket.on('data', (chunk: string) => {
      buffer += chunk;
      const line = buffer
        .split(/\r?\n/)
        .map((item) => item.trim())
        .find(Boolean);
      if (!line) return;
      if (line.startsWith('220')) {
        finish({
          connected: true,
          latencyMs: Date.now() - startedAt,
          greeting: line.slice(0, 200),
        });
        return;
      }
      fail(`SMTP 服务返回异常: ${line.slice(0, 200)}`);
    });
    socket.once('error', (error) => fail(error.message));
    socket.once('close', () => {
      if (!settled) fail('连接已关闭');
    });
  });
}
