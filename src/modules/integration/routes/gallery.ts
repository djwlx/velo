import { Hono } from 'hono';

import { requirePermission } from '../../../middleware/auth.js';
import {
  getGalleryDownloadStatusHandler,
  getGalleryFolderHandler,
  getGalleryTagStatusHandler,
  listGalleryDatesHandler,
  listGalleryFoldersByDateHandler,
  listGalleryImagesByDateHandler,
  startGalleryDownloadHandler,
  startGalleryTaggingHandler,
  trashGalleryFoldersHandler,
} from '../services/gallery-handlers.js';

export const galleryRoute = new Hono();

galleryRoute.use('*', requirePermission('admin'));

galleryRoute.get('/', listGalleryDatesHandler);
galleryRoute.get('/date', listGalleryImagesByDateHandler);
galleryRoute.get('/folders', listGalleryFoldersByDateHandler);
galleryRoute.post('/trash', trashGalleryFoldersHandler);
galleryRoute.get('/folder', getGalleryFolderHandler);
galleryRoute.get('/tag/status', getGalleryTagStatusHandler);
galleryRoute.post('/tag', startGalleryTaggingHandler);
galleryRoute.get('/download/status', getGalleryDownloadStatusHandler);
galleryRoute.post('/download', startGalleryDownloadHandler);
