import { getConfigValue } from '../../config/service.js';
import { ConfigKey } from '../../config/types.js';

export type MailConfig = {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  password: string;
  from: string;
  fromName: string;
};

export function getMailConfig(): MailConfig | null {
  const host = getConfigValue(ConfigKey.mailHost)?.trim() ?? '';
  const from = getConfigValue(ConfigKey.mailFrom)?.trim() ?? '';
  const port = Number(getConfigValue(ConfigKey.mailPort)?.trim() ?? '');
  if (!host || !from || !Number.isSafeInteger(port) || port < 1 || port > 65535) {
    return null;
  }
  return {
    host,
    port,
    secure: (getConfigValue(ConfigKey.mailSecure) ?? 'true') !== 'false',
    user: getConfigValue(ConfigKey.mailUser)?.trim() ?? '',
    password: getConfigValue(ConfigKey.mailPassword) ?? '',
    from,
    fromName: getConfigValue(ConfigKey.mailFromName)?.trim() ?? '',
  };
}
