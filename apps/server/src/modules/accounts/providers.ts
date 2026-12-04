export type AccountFieldType = 'text' | 'password' | 'number' | 'boolean';

export type AccountField = {
  key: string;
  label: string;
  type: AccountFieldType;
  required?: boolean;
  secret?: boolean;
  placeholder?: string;
  description?: string;
  default?: string | number | boolean;
};

export type AccountProvider = {
  id: string;
  name: string;
  description: string;
  /** 前端可用于展示 provider 专属登录入口 */
  login?: 'qrcode';
  fields: AccountField[];
};

export const ACCOUNT_PROVIDERS: AccountProvider[] = [
  {
    id: '115',
    name: '115 网盘',
    description: '登录 115 网盘后可使用文件管理、视频播放和随机图片功能。',
    login: 'qrcode',
    fields: [
      {
        key: 'cookie',
        label: 'Cookie',
        type: 'password',
        required: true,
        secret: true,
        placeholder: 'UID=...; CID=...; SEID=...',
        description: '可以手动填写 Cookie，也可以使用二维码登录自动获取。',
      },
      {
        key: 'localProxy',
        label: '本地代理下载',
        type: 'boolean',
        default: false,
        description: '开启后下载经过 Velo 代理，关闭后直接 302 跳转到 115 直链。',
      },
    ],
  },
];

export function getAccountProvider(providerId: string): AccountProvider | undefined {
  return ACCOUNT_PROVIDERS.find((provider) => provider.id === providerId);
}
