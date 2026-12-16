import type { HttpClient } from './http.js';
import type { BasicResponse, FileListResponse } from './types.js';

const FILE_LIST_URL = 'https://webapi.115.com/files';
const FILE_SEARCH_URL = 'https://webapi.115.com/files/search';
const FILE_DELETE_URL = 'https://webapi.115.com/rb/delete';

export type FileListOptions = {
  /** 目录 ID，根目录为 `0` */
  cid?: string;
  /** 分页偏移，默认 0 */
  offset?: number;
  /** 每页数量，默认 100 */
  limit?: number;
};

export type FileDeleteOptions = {
  /** 要删除的文件 / 文件夹 ID，可传单个或数组 */
  fileIds: string | string[];
};

export type FileSearchOptions = {
  /** 搜索关键字 */
  keyword: string;
  /** 搜索范围目录 ID，默认 `0`（全部） */
  cid?: string;
  /** 分页偏移，默认 0 */
  offset?: number;
  /** 每页数量，默认 30 */
  limit?: number;
  /** 文件类型：0 全部、1 文件夹、2 文档、3 图片、4 视频、5 音频、6 压缩包 */
  type?: number;
  /** 文件后缀过滤，例如 `mp4` */
  suffix?: string;
  /** 排序字段，默认 `file_name` */
  order?: string;
  /** 是否升序，默认 true */
  ascending?: boolean;
};

/** 文件列表与搜索相关接口 */
export class FilesAPI {
  constructor(private readonly http: HttpClient) {}

  async list(options: FileListOptions = {}): Promise<FileListResponse> {
    const query = new URLSearchParams({
      aid: '1',
      cid: options.cid ?? '0',
      o: 'user_ptime',
      asc: '1',
      offset: String(options.offset ?? 0),
      show_dir: '1',
      limit: String(options.limit ?? 100),
      snap: '0',
      natsort: '0',
      record_open_time: '1',
      format: 'json',
      fc_mix: '0',
    });
    const response = await this.http.request(
      `${FILE_LIST_URL}?${query.toString()}`,
      { method: 'GET' },
      { withCookie: true },
    );
    return (await response.json()) as FileListResponse;
  }

  /**
   * 删除文件或文件夹。
   *
   * 对应 115 的 `POST https://webapi.115.com/rb/delete`，批量删除时表单字段为
   * `fid[0]`、`fid[1]`……。
   */
  async delete(options: FileDeleteOptions): Promise<void> {
    const ids = Array.isArray(options.fileIds) ? options.fileIds : [options.fileIds];
    if (ids.length === 0) return;

    const body = new URLSearchParams();
    ids.forEach((fileId, index) => body.set(`fid[${index}]`, fileId));

    const response = await this.http.request(
      FILE_DELETE_URL,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
      },
      { withCookie: true },
    );
    const result = (await response.json()) as BasicResponse;
    if (!result.state) {
      throw new Error(
        `115 delete failed (error=${result.error ?? result.msg ?? result.errtype ?? 'unknown'}, errno=${result.errno ?? result.errNo ?? 'unknown'})`,
      );
    }
  }

  async search(options: FileSearchOptions): Promise<FileListResponse> {
    const query = new URLSearchParams({
      aid: '1',
      cid: options.cid ?? '0',
      o: options.order ?? 'file_name',
      asc: options.ascending === false ? '0' : '1',
      offset: String(options.offset ?? 0),
      show_dir: '1',
      limit: String(options.limit ?? 30),
      snap: '0',
      natsort: '0',
      record_open_time: '1',
      format: 'json',
      fc_mix: '0',
      search_value: options.keyword,
      type: String(options.type ?? 0),
      count_folders: '1',
    });
    if (options.suffix) query.set('suffix', options.suffix);
    const response = await this.http.request(
      `${FILE_SEARCH_URL}?${query.toString()}`,
      { method: 'GET' },
      { withCookie: true },
    );
    return (await response.json()) as FileListResponse;
  }
}
