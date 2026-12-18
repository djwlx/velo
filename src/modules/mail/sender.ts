import { randomUUID } from 'node:crypto';
import net from 'node:net';
import tls from 'node:tls';

import { getMailConfig } from './config.js';
import type { MailConfig } from './config.js';

export type SendMailOptions = {
  to: string;
  subject: string;
  text: string;
};

type SmtpResponse = {
  code: number;
  lines: string[];
};

class SmtpResponseError extends Error {
  readonly code: number;

  constructor(response: SmtpResponse) {
    super(`SMTP request failed (${response.code}): ${response.lines.join(' ')}`);
    this.name = 'SmtpResponseError';
    this.code = response.code;
  }
}

class SmtpSession {
  private socket: net.Socket;
  private buffer = '';
  private currentCode: number | null = null;
  private currentLines: string[] = [];
  private responses: SmtpResponse[] = [];
  private waiters: Array<{
    resolve: (response: SmtpResponse) => void;
    reject: (error: Error) => void;
  }> = [];
  private failure: Error | null = null;

  constructor(socket: net.Socket) {
    this.socket = socket;
    this.attach(socket);
  }

  private handleData = (chunk: string) => {
    this.buffer += chunk;
    let newlineIndex = this.buffer.indexOf('\n');
    while (newlineIndex >= 0) {
      const line = this.buffer.slice(0, newlineIndex).replace(/\r$/, '');
      this.buffer = this.buffer.slice(newlineIndex + 1);
      this.handleLine(line);
      newlineIndex = this.buffer.indexOf('\n');
    }
  };

  private handleError = (error: Error) => {
    this.fail(error);
  };

  private handleTimeout = () => {
    this.fail(new Error('SMTP operation timed out'));
  };

  private handleClose = () => {
    this.fail(new Error('SMTP connection closed'));
  };

  private attach(socket: net.Socket) {
    socket.setEncoding('utf8');
    socket.setTimeout(20_000);
    socket.on('data', this.handleData);
    socket.on('error', this.handleError);
    socket.on('timeout', this.handleTimeout);
    socket.on('close', this.handleClose);
  }

  private detach(socket: net.Socket) {
    socket.off('data', this.handleData);
    socket.off('error', this.handleError);
    socket.off('timeout', this.handleTimeout);
    socket.off('close', this.handleClose);
    socket.setTimeout(0);
  }

  private handleLine(line: string) {
    const match = /^(\d{3})([ -])(.*)$/.exec(line);
    if (!match) {
      if (this.currentCode !== null) this.currentLines.push(line);
      return;
    }
    const code = Number(match[1]);
    const separator = match[2];
    if (this.currentCode === null || this.currentCode !== code) {
      this.currentCode = code;
      this.currentLines = [];
    }
    this.currentLines.push(line);
    if (separator === ' ') {
      const response = { code, lines: this.currentLines };
      this.currentCode = null;
      this.currentLines = [];
      const waiter = this.waiters.shift();
      if (waiter) waiter.resolve(response);
      else this.responses.push(response);
    }
  }

  private fail(error: Error) {
    if (this.failure) return;
    this.failure = error;
    const waiters = this.waiters;
    this.waiters = [];
    for (const waiter of waiters) waiter.reject(error);
  }

  nextResponse(): Promise<SmtpResponse> {
    const response = this.responses.shift();
    if (response) return Promise.resolve(response);
    if (this.failure) return Promise.reject(this.failure);
    return new Promise((resolve, reject) => {
      this.waiters.push({ resolve, reject });
    });
  }

  writeRaw(data: string): void {
    this.socket.write(data);
  }

  async command(line: string, expectedCodes: number[]): Promise<SmtpResponse> {
    this.writeRaw(`${line}\r\n`);
    const response = await this.nextResponse();
    if (!expectedCodes.includes(response.code)) {
      throw new SmtpResponseError(response);
    }
    return response;
  }

  async upgradeToTls(host: string): Promise<void> {
    const oldSocket = this.socket;
    this.detach(oldSocket);
    const tlsSocket = tls.connect({
      socket: oldSocket,
      rejectUnauthorized: true,
      ...(net.isIP(host) ? {} : { servername: host }),
    });
    this.socket = tlsSocket;
    this.buffer = '';
    this.currentCode = null;
    this.currentLines = [];
    this.responses = [];
    this.waiters = [];
    this.failure = null;
    this.attach(tlsSocket);
    await new Promise<void>((resolve, reject) => {
      const onSecure = () => {
        tlsSocket.off('error', onError);
        resolve();
      };
      const onError = (error: Error) => {
        tlsSocket.off('secureConnect', onSecure);
        reject(error);
      };
      tlsSocket.once('secureConnect', onSecure);
      tlsSocket.once('error', onError);
    });
  }

  close(): void {
    this.detach(this.socket);
    this.socket.destroy();
  }
}

function encodeMailboxHeader(name: string, address: string): string {
  if (!name) return `<${address}>`;
  return `=?UTF-8?B?${Buffer.from(name, 'utf8').toString('base64')}?= <${address}>`;
}

function encodeWord(value: string): string {
  return `=?UTF-8?B?${Buffer.from(value, 'utf8').toString('base64')}?=`;
}

function wrapBase64(value: string): string {
  return Buffer.from(value, 'utf8')
    .toString('base64')
    .replace(/(.{76})/g, '$1\r\n');
}

function buildMessage(options: SendMailOptions, config: MailConfig): { message: string; messageId: string } {
  const domain = config.from.split('@')[1] || 'localhost';
  const messageId = `<${randomUUID()}@${domain}>`;
  const message = [
    `From: ${encodeMailboxHeader(config.fromName, config.from)}`,
    `To: <${options.to}>`,
    `Subject: ${encodeWord(options.subject)}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: ${messageId}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    wrapBase64(options.text),
  ].join('\r\n');
  return { message, messageId };
}

function validateAddress(value: string, field: string): string {
  const address = value.trim();
  if (!address || /[\r\n]/.test(address) || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(address)) {
    throw new Error(`Invalid ${field} email address`);
  }
  return address;
}

function capabilitiesText(response: SmtpResponse): string {
  return response.lines.join('\n').toLowerCase();
}

export async function sendMail(
  options: SendMailOptions,
  configOverride?: MailConfig,
): Promise<{ messageId: string; accepted: string[] }> {
  const config = configOverride ?? getMailConfig();
  if (!config) {
    throw new Error('Email configuration is incomplete');
  }
  const to = validateAddress(options.to, 'recipient');
  validateAddress(config.from, 'sender');

  const socket = config.secure
    ? tls.connect({
        host: config.host,
        port: config.port,
        rejectUnauthorized: true,
        ...(net.isIP(config.host) ? {} : { servername: config.host }),
      })
    : net.connect({ host: config.host, port: config.port });
  const session = new SmtpSession(socket);

  try {
    const greeting = await session.nextResponse();
    if (greeting.code !== 220) throw new SmtpResponseError(greeting);

    let ehlo = await session.command('EHLO velo.local', [250]);
    if (!config.secure && /\bstarttls\b/.test(capabilitiesText(ehlo))) {
      await session.command('STARTTLS', [220]);
      await session.upgradeToTls(config.host);
      ehlo = await session.command('EHLO velo.local', [250]);
    }
    const capabilities = capabilitiesText(ehlo);
    if (config.user && config.password) {
      const useLogin = /\blogin\b/.test(capabilities);
      if (useLogin) {
        await session.command('AUTH LOGIN', [334]);
        await session.command(Buffer.from(config.user, 'utf8').toString('base64'), [334]);
        await session.command(Buffer.from(config.password, 'utf8').toString('base64'), [235]);
      } else {
        const token = Buffer.from(`\0${config.user}\0${config.password}`, 'utf8').toString('base64');
        await session.command(`AUTH PLAIN ${token}`, [235]);
      }
    }

    await session.command(`MAIL FROM:<${config.from}>`, [250]);
    await session.command(`RCPT TO:<${to}>`, [250, 251]);
    await session.command('DATA', [354]);
    const { message, messageId } = buildMessage({ ...options, to }, config);
    const normalized = message.replace(/\r?\n/g, '\r\n').replace(/^\./gm, '..');
    session.writeRaw(normalized.endsWith('\r\n') ? `${normalized}.\r\n` : `${normalized}\r\n.\r\n`);
    const dataResponse = await session.nextResponse();
    if (dataResponse.code !== 250) throw new SmtpResponseError(dataResponse);

    try {
      await session.command('QUIT', [221]);
    } catch {
      // 邮件已投递，忽略退出阶段的响应异常。
    }
    return { messageId, accepted: [to] };
  } finally {
    session.close();
  }
}
