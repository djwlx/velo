import { z } from 'zod';

export interface RequestOptions {
  withCookie?: boolean;
  timeoutMs?: number;
  accept?: string;
}

export type FileItem = {
  fid: string;
  uid: number;
  aid: number;
  cid: string;
  n: string;
  s: number;
  sta: number;
  pt: string;
  pc: string;
  fc: number;
  p: number;
  m: number;
  star_time: number;
  t: string;
  te: string;
  tp: string;
  tu: string;
  to: number;
  d: number;
  c: number;
  sh: number;
  e: string;
  ico: string;
  class?: string;
  fatr: string;
  fdes: number;
  sha: string;
  q: number;
  hdf: number;
  et: number;
  epos: string;
  fvs: number;
  check_code: number;
  check_msg: string;
  fuuid: number;
  ec: number;
  fl: unknown[];
  ms: number;
  u: string;
  score: number;
  is_top: number;
};

export type DirItem = {
  cid: string;
  aid: string;
  pid: string;
  n: string;
  m: number;
  star_time: number;
  cc: string;
  sh: string;
  pc: string;
  t: string;
  te: string;
  tu: string;
  tp: string;
  to: string;
  e: string;
  p: number;
  ns: string;
  u: string;
  fc: number;
  fdes: number;
  hdf: number;
  ispl: number;
  fvs: number;
  check_code: number;
  check_msg: string;
  fuuid: number;
  ec: number;
  fl: unknown[];
  issct: number;
  score: number;
  is_top: number;
  fid?: undefined;
  class?: undefined;
};

export type FileListItem = FileItem | DirItem;

export type PathItem = {
  name: string;
  aid: string;
  cid: string;
  pid: string;
  isp: string;
};

export type FileListResponse = {
  data: FileListItem[];
  count: number;
  sys_count: number;
  page_size: number;
  aid: string;
  cid: string | number;
  is_asc: number;
  star: number;
  is_share: number;
  type: number;
  is_q: number;
  r_all: number;
  stdir: number;
  cur: number;
  min_size: number;
  max_size: number;
  record_open_time: string;
  path: PathItem[];
  fields: string;
  order: string;
  fc_mix: number;
  cost_time_1: number;
  cost_time_2: number;
  cost_time_3: number;
  cost_time_4: number;
  cost_time_5: number;
  cost_time_6: number;
  cost_time_7: number;
  cost_time_8: number;
  natsort: number;
  uid: number;
  offset: number;
  limit: number;
  suffix: string;
  last_utime: number;
  use_cache: number;
  state: boolean;
  error: string;
  errNo: number;
};

export type FileUrl = {
  url: string;
  client: number;
  desc: string | null;
  isp: string | null;
  oss_id: string;
  ooid: string;
};

export type DownloadMeta = {
  file_name: string;
  file_size: string;
  pick_code: string;
  sha1: string;
  url: FileUrl;
};

export type DownloadMetaResponse = Record<string, DownloadMeta>;

export type FileResponse = {
  state: boolean;
  msg: string;
  errno: number;
  data: string;
};

/** 115 通用操作响应，例如删除文件 */
export type BasicResponse = {
  state?: boolean | number;
  error?: string;
  errno?: number | string;
  errNo?: number;
  errtype?: string;
  msg?: string;
};

export type FileInfo = {
  /** 115 文件 ID（下载元数据中的 key） */
  file_id: string;
  file_name: string;
  file_size: string;
  url: string;
  mime: string;
};

/** 115 视频清晰度列表，key 为清晰度标识，value 为清晰度名称 */
export type VideoDefinitionList = Record<string, string>;

/** 115 视频清晰度索引，key 为清晰度标识，value 为清晰度序号 */
export type VideoDefinitionIndex = Record<string, number>;

/** 115 视频多音轨信息 */
export type VideoMultitrackInfo = {
  /** 音轨标题 */
  title: string;
  /** 是否为上次选中的音轨，1：是 */
  is_selected: string | number;
  /** 音轨同步时间 */
  sync_time?: string | number;
};

/** 115 视频字幕信息 */
export type VideoSubtitleInfo = {
  /** 字幕 ID */
  sid: string;
  /** 字幕语言 */
  language: string;
  /** 字幕标题 */
  title: string;
  /** 字幕地址 */
  url: string;
  /** 字幕类型 */
  type: string;
  /** 字幕文件 SHA1 */
  sha1: string;
  /** 字幕文件 ID */
  file_id: string;
  /** 字幕文件名 */
  file_name: string;
  /** 字幕文件提取码 */
  pick_code: string;
  /** 字幕映射 ID */
  caption_map_id: string;
  /** 是否为字幕映射，0：否；1：是 */
  is_caption_map: number;
  /** 字幕同步时间 */
  sync_time: number;
};

/** 115 视频大纲信息（示例中为空数组，具体字段以实际返回为准） */
export type VideoOutlineInfo = Record<string, unknown>;

/** 115 视频清晰度权限信息 */
export type VideoQualityAccess = {
  /** 清晰度值 */
  definition: number;
  /** 清晰度标识 */
  quality: string;
  /** 清晰度名称 */
  name: string;
  /** 是否允许播放，1：是 */
  allowed: number;
  /** 不可播放时的提示 */
  play_tip: string | null;
};

/**
 * 115 `/files/video` 接口的完整响应。
 *
 * 该类型描述 115 原始返回的数据，字段会随 115 接口调整而变化；
 * SDK 对外返回的 {@link VideoInfo} 只保留业务需要的字段。
 */
export type VideoResponse = {
  state: boolean;
  /** 是否开启内嵌字幕 */
  inlay_power: number;
  /** 是否已提交视频加速转码 */
  video_push_state: boolean;
  /** 下载地址列表 */
  download_url: string[];
  /** 文件状态 */
  file_status: number;
  /** 视频缩略图 */
  thumb_url: string;
  /** 视频高度 */
  height: string;
  /** 视频宽度 */
  width: string;
  /** 在线播放地址 */
  video_url: string;
  /** 在线播放地址（demo） */
  video_url_demo: string;
  /** 清晰度列表，key 为清晰度值，value 为清晰度名称 */
  definition_list: VideoDefinitionList;
  /** 多音轨列表 */
  multitrack_list: VideoMultitrackInfo[];
  /** 视频时长（秒） */
  play_long: string;
  /** 清晰度索引，key 为清晰度值，value 为清晰度序号 */
  definition_index: VideoDefinitionIndex;
  /** 字幕列表 */
  subtitle_info: VideoSubtitleInfo[];
  /** 视频大纲列表 */
  outline_info: VideoOutlineInfo[];
  /** 文件提取码 */
  pick_code: string;
  /** 文件名 */
  file_name: string;
  /** 文件大小（字节） */
  file_size: string;
  /** 父目录 ID */
  parent_id: string;
  /** 文件 ID */
  file_id: string;
  /** 是否收藏，0：否；1：是 */
  is_mark: string;
  /** 文件 SHA1 */
  sha1: string;
  /** 是否 Dolby Vision，-1：未知；0：否；1：是 */
  is_dolby_vision: number;
  /** 是否 HDR，-1：未知；0：否；1：是 */
  is_hdr: number;
  /** HDR 类型 */
  hdr_type: string;
  /** Dolby Vision profile */
  dv_profile: string;
  /** 音频列表 */
  audio_list: string;
  /** 记忆的清晰度 */
  user_def: string;
  /** 记忆的视频旋转角度 */
  user_rotate: number;
  /** 视频翻转方向，0：不翻转；1：水平翻转；2：垂直翻转 */
  user_turn: number;
  /** 原文件播放地址 */
  origin_file_url: string;
  /** 是否优先使用原文件，0：否；1：是 */
  prefer_origin_file: number;
  /** 清晰度播放权限列表 */
  play_quality_access: VideoQualityAccess[];
  /** 默认播放的清晰度 */
  play_default_definition: number;
  /** 视频正在转码时返回的排队地址 */
  queue_url?: string;
  /** 失败原因 */
  error?: string;
};

/** SDK 对外返回的视频信息，只保留业务需要的字段 */
export type VideoInfo = {
  file_name: string;
  file_size: string;
  video_url: string;
  video_url_demo?: string;
  definition_list?: VideoDefinitionList;
};

export const qrTokenResponseSchema = z.object({
  state: z.union([z.boolean(), z.number()]).optional(),
  code: z.number().int(),
  message: z.string(),
  data: z.object({
    uid: z.string().min(1).max(128),
    time: z.coerce.number().int().positive(),
    sign: z.string().min(1).max(512),
    qrcode: z.string().url(),
  }),
});

export const qrStatusResponseSchema = z.object({
  state: z.union([z.boolean(), z.number()]).optional(),
  data: z.object({ status: z.number().int() }),
});

export const qrLoginResponseSchema = z.object({
  state: z.union([z.boolean(), z.number()]).optional(),
  data: z.object({
    cookie: z.record(z.string(), z.union([z.string(), z.number()])),
  }),
});

export const userInfoResponseSchema = z.object({
  state: z.union([z.boolean(), z.number()]).optional(),
  data: z
    .object({
      device: z.number().int().optional(),
      rank: z.number().int().optional(),
      liang: z.number().int().optional(),
      mark: z.number().int().optional(),
      mark1: z.number().int().optional(),
      mark3: z.number().int().optional(),
      vip: z.number().int().optional(),
      expire: z.number().int().optional(),
      global: z.number().int().optional(),
      forever: z.number().int().optional(),
      is_privilege: z.boolean().optional(),
      privilege: z
        .object({
          start: z.number().int().optional(),
          expire: z.number().int().optional(),
          state: z.boolean().optional(),
          mark: z.number().int().optional(),
        })
        .optional(),
      user_name: z.string().max(128).optional(),
      face: z.string().max(2048).optional(),
      user_id: z.number().int().optional(),
      display_uid: z.string().max(128).optional(),
      forever_name: z.string().max(128).optional(),
    })
    .passthrough()
    .nullable()
    .optional(),
});

export type QrTokenResponse = z.infer<typeof qrTokenResponseSchema>;
export type QrLoginToken = Omit<QrTokenResponse['data'], 'qrcode'>;
export type UserInfoResponse = z.infer<typeof userInfoResponseSchema>;
