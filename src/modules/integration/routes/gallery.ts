import { Hono } from 'hono';

import { requirePermission } from '../../../middleware/auth.js';
import {
  getGalleryFolderHandler,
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
galleryRoute.post('/tag', startGalleryTaggingHandler);
galleryRoute.post('/download', startGalleryDownloadHandler);
