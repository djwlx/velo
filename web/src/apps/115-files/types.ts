export interface BreadcrumbEntry {
  cid: string;
  name: string;
}
export interface ItemsType {
  id: string;
  name: string;
  size?: number;
  isDir: boolean;
  previewable?: boolean;
  cid?: string;
  pickCode?: string | null;
}
