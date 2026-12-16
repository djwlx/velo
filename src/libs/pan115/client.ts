import { DownloadAPI } from './download.js';
import { FilesAPI } from './files.js';
import { HttpClient } from './http.js';
import type { ClientOptions } from './http.js';
import { UserAPI } from './user.js';
import { VideoAPI } from './video.js';

/**
 * 115 网盘 SDK 主客户端。
 *
 * 按业务模块拆分为 user / files / download / video 四个 API。
 */
export class Client115 {
  readonly user: UserAPI;
  readonly files: FilesAPI;
  readonly download: DownloadAPI;
  readonly video: VideoAPI;
  readonly userAgent: string;

  constructor(options: ClientOptions) {
    const http = new HttpClient(options);

    this.user = new UserAPI(http);
    this.files = new FilesAPI(http);
    this.download = new DownloadAPI(http);
    this.video = new VideoAPI(http);
    this.userAgent = http.userAgent;
  }
}
