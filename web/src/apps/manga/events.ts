export const MANGA_LIBRARY_CHANGED_EVENT = 'manga-library-changed';

export function notifyMangaLibraryChanged(): void {
  window.dispatchEvent(new Event(MANGA_LIBRARY_CHANGED_EVENT));
}
