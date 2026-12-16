import type { HttpClient } from './http.js';
import {
  qrLoginResponseSchema,
  qrStatusResponseSchema,
  qrTokenResponseSchema,
  userInfoResponseSchema,
} from './types.js';
import type { QrLoginToken } from './types.js';

const QR_TOKEN_URL = 'https://qrcodeapi.115.com/api/1.0/web/1.0/token/';
const QR_STATUS_URL = 'https://qrcodeapi.115.com/get/status/';
const QR_IMAGE_URL = 'https://qrcodeapi.115.com/api/1.0/web/1.0/qrcode';
const QR_LOGIN_URL = 'https://passportapi.115.com/app/1.0/ios/1.0/login/qrcode';
const USER_INFO_URL = 'https://my.115.com/';
const MAX_QR_IMAGE_BYTES = 256 * 1024;
const QR_STATUS_TIMEOUT_MS = 30_000;

/** 用户信息与扫码登录相关接口 */
export class UserAPI {
  constructor(private readonly http: HttpClient) {}

  async getInfo(): Promise<{ userName: string; avatarUrl: string | null } | null> {
    const url = new URL(USER_INFO_URL);
    url.searchParams.set('ct', 'ajax');
    url.searchParams.set('ac', 'nav');
    url.searchParams.set('_', String(Math.floor(Date.now() / 1000)));
    const response = await this.http.request(
      url.toString(),
      { method: 'GET' },
      { withCookie: true, timeoutMs: 10_000 },
    );
    const profileResponse = userInfoResponseSchema.parse(await response.json());
    if (profileResponse.state === false || profileResponse.state === 0) return null;

    const profile = profileResponse.data;
    if (!profile) return null;

    let avatarUrl: string | null = null;
    if (profile.face) {
      try {
        const candidate = new URL(profile.face, USER_INFO_URL);
        if (
          candidate.protocol === 'https:' &&
          (candidate.hostname === '115.com' || candidate.hostname.endsWith('.115.com'))
        ) {
          avatarUrl = candidate.toString();
        }
      } catch {
        avatarUrl = null;
      }
    }

    return {
      userName: profile.user_name?.trim() || '115 用户',
      avatarUrl,
    };
  }

  async getQrCode(): Promise<{ token: QrLoginToken; imageDataUrl: string }> {
    const rawToken: unknown = await (
      await this.http.request(QR_TOKEN_URL, {}, { timeoutMs: 10_000 })
    ).json();
    const tokenResponse = qrTokenResponseSchema.parse(rawToken);
    if (tokenResponse.state === false || tokenResponse.state === 0) {
      throw new Error('115 QR token request failed');
    }

    const token = tokenResponse.data;
    const imageUrl = new URL(QR_IMAGE_URL);
    imageUrl.searchParams.set('uid', token.uid);
    const imageResponse = await this.http.request(
      imageUrl.toString(),
      {},
      { timeoutMs: 10_000, accept: 'image/png' },
    );
    const contentType = imageResponse.headers.get('content-type')?.split(';')[0];
    if (!imageResponse.ok || contentType !== 'image/png' || !imageResponse.body) {
      throw new Error('115 QR image request failed');
    }

    const reader = imageResponse.body.getReader();
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_QR_IMAGE_BYTES) {
        await reader.cancel();
        throw new Error('115 QR image exceeded the size limit');
      }
      chunks.push(value);
    }
    if (totalBytes === 0) throw new Error('115 QR image is empty');

    return {
      token,
      imageDataUrl: `data:image/png;base64,${Buffer.concat(chunks).toString('base64')}`,
    };
  }

  async getQrStatus(token: QrLoginToken): Promise<number> {
    const statusUrl = new URL(QR_STATUS_URL);
    statusUrl.search = new URLSearchParams({
      uid: token.uid,
      time: String(token.time),
      sign: token.sign,
    }).toString();
    const rawStatus: unknown = await (
      await this.http.request(statusUrl.toString(), {}, { timeoutMs: QR_STATUS_TIMEOUT_MS })
    ).json();
    const statusResponse = qrStatusResponseSchema.parse(rawStatus);
    if (statusResponse.state === false || statusResponse.state === 0) {
      throw new Error('115 QR status request failed');
    }
    return statusResponse.data.status;
  }

  async loginWithQrCode(uid: string): Promise<string> {
    const body = new FormData();
    body.set('account', uid);
    body.set('app', 'ios');
    const rawResult: unknown = await (
      await this.http.request(QR_LOGIN_URL, { method: 'POST', body }, { timeoutMs: 10_000 })
    ).json();
    const loginResponse = qrLoginResponseSchema.parse(rawResult);
    if (loginResponse.state === false || loginResponse.state === 0) {
      throw new Error('115 QR login failed');
    }

    const entries = Object.entries(loginResponse.data.cookie);
    if (
      entries.length === 0 ||
      entries.some(
        ([name, value]) => !/^[A-Za-z0-9_-]{1,64}$/.test(name) || /[;\r\n]/.test(String(value)),
      )
    ) {
      throw new Error('115 QR login returned invalid cookies');
    }

    return entries.map(([name, value]) => `${name}=${value}`).join('; ');
  }
}
