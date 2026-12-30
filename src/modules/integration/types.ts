export type PicCategory = 1 | 2;

export type PicRequestOptions = {
  signal?: AbortSignal;
};

export type PicSearchOptions = PicRequestOptions & {
  keyword?: string;
};

export type ProviderPicImage = {
  url: string;
  width?: number;
  height?: number;
};

export type ProviderPic = {
  id: string;
  title: string;
  url: string;
  pageUrl: string;
  tags: string[];
  width?: number;
  height?: number;
  /** 内容发布日期，用于按日期缓存；部分来源可能缺失。 */
  publishedAt?: Date;
  /** 当前图片所属系列的全部图片；单图来源只有当前图片一项。 */
  images: ProviderPicImage[];
};

export type PicItem = ProviderPic & {
  provider: string;
  providerName: string;
  category: PicCategory;
  fileId?: number;
  localPath?: string;
  downloadStatus?: string;
};

export type PicProvider = {
  key: string;
  name: string;
  category: PicCategory;
  referer?: string;
  /** 下载正文图片时额外附带的请求头；值为 null 表示移除默认请求头。 */
  imageHeaders?: Readonly<Record<string, string | null>>;
  random(options?: PicSearchOptions): Promise<ProviderPic | null>;
  isAvailable(options?: PicRequestOptions): Promise<boolean>;
  /** 获取某一天（YYYY-MM-DD）的全部内容，用于按日期查询。 */
  listByDate(date: string, options?: PicRequestOptions): Promise<ProviderPic[]>;

  /** 从最新内容开始向后获取指定数量的系列。 */
  listLatest(limit: number, options?: PicRequestOptions): Promise<ProviderPic[]>;
};
