import { createTransport } from 'nodemailer';

import { getMailConfig } from './config.js';
import type { MailConfig } from './config.js';

export type SendMailOptions = {
  to: string;
  subject: string;
  text: string;
};

export type SendMailResult = {
  messageId: string;
  accepted: string[];
};

const SMTP_TIMEOUT_MS = 20_000;

export function createMailTransport(config: MailConfig) {
  return createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    connectionTimeout: SMTP_TIMEOUT_MS,
    greetingTimeout: SMTP_TIMEOUT_MS,
    socketTimeout: SMTP_TIMEOUT_MS,
    tls: { rejectUnauthorized: true },
    ...(config.user && config.password
      ? { auth: { user: config.user, pass: config.password } }
      : {}),
  });
}

export async function sendMail(
  options: SendMailOptions,
  configOverride?: MailConfig,
): Promise<SendMailResult> {
  const config = configOverride ?? getMailConfig();
  if (!config) {
    throw new Error('Email configuration is incomplete');
  }

  const transporter = createMailTransport(config);
  try {
    const info = await transporter.sendMail({
      from: config.fromName ? { name: config.fromName, address: config.from } : config.from,
      to: options.to,
      subject: options.subject,
      text: options.text,
    });
    return {
      messageId: info.messageId,
      accepted: info.accepted ?? [options.to],
    };
  } finally {
    transporter.close();
  }
}
