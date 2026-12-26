export const GALLERY_REFRESH_EVENT = 'velo:external-gallery-refresh';
export const GALLERY_FAVORITE_CHANGED_EVENT =
  'velo:external-gallery-favorite-changed';

export type GalleryFavoriteChange = {
  id: number;
  favorite: boolean;
  cloudflareUrl?: string;
};

let refreshPending = false;

/** 图库页可能尚未挂载（例如直接打开相册），用挂起标记保证返回时仍能触发刷新。 */
export function requestGalleryRefresh() {
  refreshPending = true;
  window.dispatchEvent(new Event(GALLERY_REFRESH_EVENT));
}

export function consumeGalleryRefreshRequest(): boolean {
  const pending = refreshPending;
  refreshPending = false;
  return pending;
}

export function notifyGalleryFavoriteChange(change: GalleryFavoriteChange) {
  window.dispatchEvent(
    new CustomEvent<GalleryFavoriteChange>(GALLERY_FAVORITE_CHANGED_EVENT, {
      detail: change,
    })
  );
}
