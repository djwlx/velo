import mime from 'mime-types';

import { secret } from './crypto.js';
import type { HttpClient } from './http.js';
import type { DownloadMetaResponse, FileInfo, FileResponse } from './types.js';

const DOWNLOAD_URL = 'https://proapi.115.com/app/chrome/downurl';

export type DownloadUrlOptions = {
  /** 文件提取码 */
  pickCode: string;
};

/** 下载地址相关接口 */
export class DownloadAPI {
  constructor(private readonly http: HttpClient) {}

  async getUrl(options: DownloadUrlOptions): Promise<FileInfo> {
    const timestamp = Math.floor(Date.now() / 1000);
    const encoded = secret.encode(JSON.stringify({ pickcode: options.pickCode }), timestamp);
    const body = new FormData();
    body.append('data', encoded.data);
    const response = (await (
      await this.http.request(DOWNLOAD_URL, { method: 'POST', body }, { withCookie: true })
    ).json()) as FileResponse;
    if (!response.state || !response.data) {
      throw new Error(
        `115 returned no download metadata (msg=${response.msg}, errno=${response.errno})`,
      );
    }
    let decoded: string;
    try {
      decoded = secret.decode(response.data, encoded.key);
    } catch {
      throw new Error('115 download metadata could not be decoded');
    }
    try {
      const meta = JSON.parse(decoded) as DownloadMetaResponse;
      // 115 下载元数据以文件 ID 作为 key，删除文件时需要用到它。
      const [fileId, entry] = Object.entries(meta)[0];
      return {
        file_id: fileId,
        file_name: entry.file_name,
        file_size: entry.file_size,
        url: entry.url.url,
        mime: mime.lookup(entry.file_name) || 'application/octet-stream',
      };
    } catch {
      throw new Error('115 download metadata is invalid');
    }
  }
}
