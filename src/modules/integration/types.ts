export type PicCategory = 1 | 2;

export const PIC_CATEGORY_LABELS: Record<PicCategory, string> = {
  1: '三次元',
  2: '二次元',
};

export type PicRequestOptions = {
  signal?: AbortSignal;
};

export type PicSearchOptions = PicRequestOptions & {
  keyword?: string;
};

export type ProviderPic = {
  id: string;
  title: string;
  url: string;
  pageUrl: string;
  tags: string[];
  width?: number;
  height?: number;
};

export type PicItem = ProviderPic & {
  provider: string;
  providerName: string;
  category: PicCategory;
};

export type PicProvider = {
  key: string;
  name: string;
  category: PicCategory;
  referer?: string;
  random(options?: PicSearchOptions): Promise<ProviderPic | null>;
  isAvailable(options?: PicRequestOptions): Promise<boolean>;
};
