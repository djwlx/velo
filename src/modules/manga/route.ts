import { Hono } from 'hono';

import {
  checkMangaLibraryUpdatesHandler,
  downloadMangaLibraryHandler,
  getMangaLibraryChapterPageHandler,
  getMangaLibraryChapterPagesHandler,
  getMangaLibraryCoverHandler,
  getMangaDownloadInfoHandler,
  getMangaLibrarySeriesHandler,
  getMangaProviderChaptersHandler,
  getMangaProviderPagesHandler,
  getMangaProviderSeriesHandler,
  getMangaProxyImageHandler,
  getMangaQualitiesHandler,
  listMangaLibraryHandler,
  listMangaProvidersHandler,
  searchMangaHandler,
  testMangaProviderHandler,
  updateMangaLibraryMetadataHandler,
  updateMangaLibrarySeriesHandler,
} from './services/providers-handlers.js';

export const mangaRoute = new Hono();

mangaRoute.get('/qualities', getMangaQualitiesHandler);
mangaRoute.get('/download-info', getMangaDownloadInfoHandler);
mangaRoute.get('/library', listMangaLibraryHandler);
mangaRoute.get('/library/series', getMangaLibrarySeriesHandler);
mangaRoute.put('/library/series/metadata', updateMangaLibraryMetadataHandler);
mangaRoute.post('/library/check-updates', checkMangaLibraryUpdatesHandler);
mangaRoute.post('/library/update', updateMangaLibrarySeriesHandler);
mangaRoute.get('/library/cover', getMangaLibraryCoverHandler);
mangaRoute.get('/library/chapter/:id/pages', getMangaLibraryChapterPagesHandler);
mangaRoute.get('/library/chapter/:id/page/:index', getMangaLibraryChapterPageHandler);
mangaRoute.post('/library/download', downloadMangaLibraryHandler);
mangaRoute.get('/providers', listMangaProvidersHandler);
mangaRoute.post('/providers/:key/test', testMangaProviderHandler);
mangaRoute.get('/search', searchMangaHandler);
mangaRoute.get('/image', getMangaProxyImageHandler);
mangaRoute.get('/providers/:key/series/:id', getMangaProviderSeriesHandler);
mangaRoute.get('/providers/:key/series/:id/chapters', getMangaProviderChaptersHandler);
mangaRoute.get('/providers/:key/chapters/:id/pages', getMangaProviderPagesHandler);
