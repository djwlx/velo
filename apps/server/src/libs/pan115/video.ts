import type { HttpClient } from './http.js';
import type { VideoInfo, VideoResponse } from './types.js';

const VIDEO_URL = 'https://webapi.115.com/files/video';

export type VideoInfoOptions = {
  /** 文件提取码 */
  pickCode: string;
};

/** 视频播放相关接口 */
export class VideoAPI {
  constructor(private readonly http: HttpClient) {}

  async getInfo(options: VideoInfoOptions): Promise<VideoInfo> {
    const url = new URL(VIDEO_URL);
    url.searchParams.set('pickcode', options.pickCode);
    const response = await this.http.request(
      url.toString(),
      { method: 'GET' },
      { withCookie: true, timeoutMs: 10_000 },
    );
    const raw = (await response.json()) as VideoResponse;

    if (!raw.state || typeof raw.video_url !== 'string' || !raw.video_url) {
      throw new Error(`115 returned no video stream (error=${raw.error ?? 'unknown'})`);
    }

    return {
      file_name: typeof raw.file_name === 'string' ? raw.file_name : '',
      file_size: typeof raw.file_size === 'string' ? raw.file_size : '0',
      video_url: raw.video_url,
      ...(typeof raw.video_url_demo === 'string' ? { video_url_demo: raw.video_url_demo } : {}),
      ...(raw.definition_list && typeof raw.definition_list === 'object'
        ? { definition_list: raw.definition_list as Record<string, string> }
        : {}),
    };
  }
}
