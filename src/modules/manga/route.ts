import { Hono } from 'hono';

import {
  generateMangaLibraryKomgaHandler,
  getMangaLibraryRootsHandler,
  getMangaLibraryStructureHandler,
  linkMangaLibrarySeriesHandler,
  putMangaLibraryRootsHandler,
  scanMangaLibraryHandler,
  scrapeMangaLibrarySeriesHandler,
  unlinkMangaLibrarySeriesHandler,
  updateMangaLibraryCoverHandler,
} from './services/local-library-handlers.js';
import {
  checkMangaLibrarySeriesUpdatesHandler,
  checkMangaLibraryUpdatesHandler,
  deleteMangaLibraryChapterHandler,
  deleteMangaLibrarySeriesHandler,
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
  reorderMangaLibraryChaptersHandler,
  searchMangaHandler,
  testMangaProviderHandler,
  updateMangaLibraryChapterHandler,
  updateMangaLibraryMetadataHandler,
  updateMangaLibrarySeriesHandler,
} from './services/providers-handlers.js';

export const mangaRoute = new Hono();

mangaRoute.get('/qualities', getMangaQualitiesHandler);
mangaRoute.get('/download-info', getMangaDownloadInfoHandler);
mangaRoute.get('/library', listMangaLibraryHandler);
mangaRoute.get('/library/roots', getMangaLibraryRootsHandler);
mangaRoute.put('/library/roots', putMangaLibraryRootsHandler);
mangaRoute.post('/library/scan', scanMangaLibraryHandler);
mangaRoute.get('/library/series', getMangaLibrarySeriesHandler);
mangaRoute.get('/library/series/structure', getMangaLibraryStructureHandler);
mangaRoute.post('/library/series/cover', updateMangaLibraryCoverHandler);
mangaRoute.post('/library/series/komga', generateMangaLibraryKomgaHandler);
mangaRoute.post('/library/series/link', linkMangaLibrarySeriesHandler);
mangaRoute.post('/library/series/scrape', scrapeMangaLibrarySeriesHandler);
mangaRoute.delete('/library/series/association', unlinkMangaLibrarySeriesHandler);
mangaRoute.put('/library/series/metadata', updateMangaLibraryMetadataHandler);
mangaRoute.put('/library/series/order', reorderMangaLibraryChaptersHandler);
mangaRoute.delete('/library/series', deleteMangaLibrarySeriesHandler);
mangaRoute.put('/library/chapter/:id', updateMangaLibraryChapterHandler);
mangaRoute.delete('/library/chapter/:id', deleteMangaLibraryChapterHandler);
mangaRoute.post('/library/check-updates', checkMangaLibraryUpdatesHandler);
mangaRoute.post('/library/series/check-updates', checkMangaLibrarySeriesUpdatesHandler);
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
