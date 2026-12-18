import type { HttpClient } from './http.js';
import type { AstrBotImMessageRequest } from './models.js';
import type { AstrBotRequestOptions } from './types.js';

/** IM 主动消息相关接口。 */
export class ImAPI {
  constructor(private readonly http: HttpClient) {}

  /** 向指定 UMO 发送文本或消息段数组。需要 `im` scope。 */
  async sendMessage(
    request: AstrBotImMessageRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<void> {
    await this.http.request<unknown>(
      '/api/v1/im/messages',
      { method: 'POST', body: JSON.stringify(request) },
      options,
    );
  }

  /** 列出当前活跃的 IM 机器人 ID。需要 `im` scope。 */
  listBots<T = string[]>(options: AstrBotRequestOptions = {}): Promise<T> {
    return this.http.request<T>('/api/v1/im/bots', { method: 'GET' }, options);
  }
}
