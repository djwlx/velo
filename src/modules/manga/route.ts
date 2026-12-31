import { Hono } from 'hono';

import {
  addMangaFollowHandler,
  checkMangaFollowUpdatesHandler,
  deleteMangaFollowHandler,
  downloadMangaFollowHandler,
  listMangaFollowHandler,
  setMangaFollowChaptersHandler,
  updateMangaFollowHandler,
} from './services/follow-handlers.js';
import {
  compareMangaLibraryQualityHandler,
  generateMangaLibraryKomgaHandler,
  generateMangaLibrarySeriesJsonHandler,
  getMangaLibraryOrganizeOptionsHandler,
  getMangaLibraryRootsHandler,
  getMangaLibraryStructureHandler,
  organizeMangaLibrarySeriesHandler,
  putMangaLibraryRootsHandler,
  renameMangaLibraryChapterFilesHandler,
  scanMangaLibraryHandler,
  updateMangaLibraryChapterComicInfoHandler,
  updateMangaLibraryCoverHandler,
} from './services/local-library-handlers.js';
import {
  deleteMangaLibraryChapterHandler,
  deleteMangaLibrarySeriesHandler,
  getMangaDownloadInfoHandler,
  getMangaLibraryChapterPageHandler,
  getMangaLibraryChapterPagesHandler,
  getMangaLibraryCoverHandler,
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
  updateMangaLibraryCoverFromChapterPageHandler,
  updateMangaLibraryMetadataHandler,
} from './services/providers-handlers.js';

export const mangaRoute = new Hono();

mangaRoute.get('/qualities', getMangaQualitiesHandler);
mangaRoute.get('/download-info', getMangaDownloadInfoHandler);

mangaRoute.get('/follow', listMangaFollowHandler);
mangaRoute.post('/follow', addMangaFollowHandler);
mangaRoute.delete('/follow', deleteMangaFollowHandler);
mangaRoute.put('/follow/chapters', setMangaFollowChaptersHandler);
mangaRoute.post('/follow/check-updates', checkMangaFollowUpdatesHandler);
mangaRoute.post('/follow/update', updateMangaFollowHandler);
mangaRoute.post('/follow/download', downloadMangaFollowHandler);

mangaRoute.get('/library', listMangaLibraryHandler);
mangaRoute.get('/library/roots', getMangaLibraryRootsHandler);
mangaRoute.put('/library/roots', putMangaLibraryRootsHandler);
mangaRoute.post('/library/scan', scanMangaLibraryHandler);
mangaRoute.get('/library/series', getMangaLibrarySeriesHandler);
mangaRoute.get('/library/series/structure', getMangaLibraryStructureHandler);
mangaRoute.post('/library/series/cover', updateMangaLibraryCoverHandler);
mangaRoute.post('/library/series/komga', generateMangaLibraryKomgaHandler);
mangaRoute.post('/library/series/quality-compare', compareMangaLibraryQualityHandler);
mangaRoute.get('/library/series/organize-options', getMangaLibraryOrganizeOptionsHandler);
mangaRoute.post('/library/series/organize', organizeMangaLibrarySeriesHandler);
mangaRoute.post('/library/series/json-from-chapter', generateMangaLibrarySeriesJsonHandler);
mangaRoute.post('/library/series/rename-chapters', renameMangaLibraryChapterFilesHandler);
mangaRoute.put('/library/series/metadata', updateMangaLibraryMetadataHandler);
mangaRoute.delete('/library/series', deleteMangaLibrarySeriesHandler);
mangaRoute.put('/library/chapter/:id/comicinfo', updateMangaLibraryChapterComicInfoHandler);
mangaRoute.post('/library/chapter/:id/cover', updateMangaLibraryCoverFromChapterPageHandler);
mangaRoute.delete('/library/chapter/:id', deleteMangaLibraryChapterHandler);
mangaRoute.get('/library/cover', getMangaLibraryCoverHandler);
mangaRoute.get('/library/chapter/:id/pages', getMangaLibraryChapterPagesHandler);
mangaRoute.get('/library/chapter/:id/page/:index', getMangaLibraryChapterPageHandler);

mangaRoute.get('/providers', listMangaProvidersHandler);
mangaRoute.post('/providers/:key/test', testMangaProviderHandler);
mangaRoute.get('/search', searchMangaHandler);
mangaRoute.get('/image', getMangaProxyImageHandler);
mangaRoute.get('/providers/:key/series/:id', getMangaProviderSeriesHandler);
mangaRoute.get('/providers/:key/series/:id/chapters', getMangaProviderChaptersHandler);
mangaRoute.get('/providers/:key/chapters/:id/pages', getMangaProviderPagesHandler);
