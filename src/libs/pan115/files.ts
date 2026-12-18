import type { HttpClient } from './http.js';
import type { BasicResponse, FileListResponse } from './types.js';

const FILE_LIST_URL = 'https://webapi.115.com/files';
const FILE_SEARCH_URL = 'https://webapi.115.com/files/search';
const FILE_DELETE_URL = 'https://webapi.115.com/rb/delete';
const FILE_UPLOAD_INIT_URL = 'https://uplb.115.com/3.0/sampleinitupload.php';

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

export type FileUploadInput = Blob | Uint8Array | ArrayBuffer;

export type FileUploadOptions = {
  /** 目标目录 ID，根目录为 `0` */
  cid?: string;
  /** 上传文件名；传入 `File` 时默认使用 `File.name` */
  filename?: string;
  /** 上传 MIME 类型 */
  contentType?: string;
};

export type FileUploadInitResponse = {
  state?: boolean | number;
  errmsg?: string;
  error?: string;
  status?: number;
  object?: string;
  accessid?: string;
  host?: string;
  policy?: string;
  signature?: string;
  callback?: string;
};

export type FileUploadResult = {
  state?: boolean | number;
  code?: number;
  message?: string;
  msg?: string;
  data?: Record<string, unknown>;
  [key: string]: unknown;
};

function uploadBlob(file: FileUploadInput, contentType: string): Blob {
  if (file instanceof Blob) {
    if (contentType !== file.type) return new Blob([file], { type: contentType });
    return file;
  }
  const bytes = file instanceof Uint8Array ? new Uint8Array(file) : file;
  return new Blob([bytes], { type: contentType });
}

function failureMessage(result: {
  errmsg?: string;
  error?: string;
  message?: string;
  msg?: string;
}): string {
  return result.errmsg ?? result.message ?? result.msg ?? result.error ?? 'unknown';
}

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

  /**
   * 上传文件到指定目录。
   *
   * 先通过 `sampleinitupload.php` 获取 OSS 直传凭证，再携带原样 `callback` 上传到 OSS，
   * 由 115 回调完成文件登记。
   */
  async upload(file: FileUploadInput, options: FileUploadOptions = {}): Promise<FileUploadResult> {
    const filename =
      options.filename?.trim() ||
      (typeof File !== 'undefined' && file instanceof File ? file.name : '') ||
      'file';
    if (!filename || filename.length > 255) {
      throw new Error('115 upload filename is invalid');
    }
    const cid = options.cid?.trim() || '0';
    if (!/^\d{1,64}$/.test(cid)) throw new Error('115 upload cid is invalid');
    const contentType =
      options.contentType?.trim() ||
      (file instanceof Blob ? file.type : '') ||
      'application/octet-stream';
    const blob = uploadBlob(file, contentType);

    const initForm = new URLSearchParams({
      filename,
      filesize: String(blob.size),
      target: `U_1_${cid}`,
    });
    const initResponse = await this.http.request(
      FILE_UPLOAD_INIT_URL,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Origin: 'https://115.com',
          Referer: 'https://115.com/',
        },
        body: initForm,
      },
      { withCookie: true, timeoutMs: 60_000 },
    );
    const init = (await initResponse.json()) as FileUploadInitResponse;
    if (
      init.state === false ||
      init.state === 0 ||
      !init.object ||
      !init.accessid ||
      !init.host ||
      !init.policy ||
      !init.signature
    ) {
      throw new Error(`115 upload init failed (error=${failureMessage(init)})`);
    }

    const host = /^https?:\/\//i.test(init.host) ? init.host : `https://${init.host}`;
    const form = new FormData();
    form.append('name', filename);
    form.append('key', init.object);
    form.append('policy', init.policy);
    form.append('OSSAccessKeyId', init.accessid);
    form.append('success_action_status', '200');
    if (init.callback) form.append('callback', init.callback);
    form.append('signature', init.signature);
    form.append('file', blob, filename);

    const uploadResponse = await this.http.request(
      host,
      { method: 'POST', body: form },
      { accept: 'application/json', timeoutMs: 300_000 },
    );
    const result = (await uploadResponse.json()) as FileUploadResult;
    if (result.state === false || result.state === 0) {
      throw new Error(`115 upload failed (error=${failureMessage(result)})`);
    }
    return result;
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
