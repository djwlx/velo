import { Hono } from 'hono';

import {
  downloadMangaLibraryHandler,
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
} from './services/providers-handlers.js';

export const mangaRoute = new Hono();

mangaRoute.get('/qualities', getMangaQualitiesHandler);
mangaRoute.get('/download-info', getMangaDownloadInfoHandler);
mangaRoute.get('/library', listMangaLibraryHandler);
mangaRoute.get('/library/series', getMangaLibrarySeriesHandler);
mangaRoute.get('/library/cover', getMangaLibraryCoverHandler);
mangaRoute.post('/library/download', downloadMangaLibraryHandler);
mangaRoute.get('/providers', listMangaProvidersHandler);
mangaRoute.post('/providers/:key/test', testMangaProviderHandler);
mangaRoute.get('/search', searchMangaHandler);
mangaRoute.get('/image', getMangaProxyImageHandler);
mangaRoute.get('/providers/:key/series/:id', getMangaProviderSeriesHandler);
mangaRoute.get('/providers/:key/series/:id/chapters', getMangaProviderChaptersHandler);
mangaRoute.get('/providers/:key/chapters/:id/pages', getMangaProviderPagesHandler);
