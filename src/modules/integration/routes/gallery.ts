import { Hono } from 'hono';

import { requirePermission } from '../../../middleware/auth.js';
import {
  getGalleryFolderHandler,
  listGalleryAlbumsHandler,
  listGalleryFavoritesHandler,
  listGalleryImagesHandler,
  setGalleryFavoriteHandler,
  startGalleryDownloadHandler,
  startGalleryTaggingHandler,
  trashGalleryFoldersHandler,
  uploadMissingGalleryFavoritesToCloudflareHandler,
} from '../services/gallery-handlers.js';

export const galleryRoute = new Hono();

galleryRoute.use('*', requirePermission('admin'));

galleryRoute.get('/images', listGalleryImagesHandler);
galleryRoute.get('/favorites', listGalleryFavoritesHandler);
galleryRoute.post('/favorites/cloudflare-upload', uploadMissingGalleryFavoritesToCloudflareHandler);
galleryRoute.post('/favorite', setGalleryFavoriteHandler);
galleryRoute.get('/albums', listGalleryAlbumsHandler);
galleryRoute.post('/trash', trashGalleryFoldersHandler);
galleryRoute.get('/folder', getGalleryFolderHandler);
galleryRoute.post('/tag', startGalleryTaggingHandler);
galleryRoute.post('/download', startGalleryDownloadHandler);
