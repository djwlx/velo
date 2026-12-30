import { Hono } from 'hono';

import {
  getMangaProviderChaptersHandler,
  getMangaProviderPagesHandler,
  getMangaProviderSeriesHandler,
  getMangaProxyImageHandler,
  listMangaProvidersHandler,
  searchMangaHandler,
  testMangaProviderHandler,
} from './services/providers-handlers.js';

export const mangaRoute = new Hono();

mangaRoute.get('/providers', listMangaProvidersHandler);
mangaRoute.post('/providers/:key/test', testMangaProviderHandler);
mangaRoute.get('/search', searchMangaHandler);
mangaRoute.get('/image', getMangaProxyImageHandler);
mangaRoute.get('/providers/:key/series/:id', getMangaProviderSeriesHandler);
mangaRoute.get('/providers/:key/series/:id/chapters', getMangaProviderChaptersHandler);
mangaRoute.get('/providers/:key/chapters/:id/pages', getMangaProviderPagesHandler);
