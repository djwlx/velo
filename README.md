# velo

Bun repository for the Velo project. The Hono + Drizzle server lives at the
repository root, and the Vite + React web client lives in `web/`.

## Structure

- `src/`: API server source (Bun runs TypeScript directly)
- `drizzle/`: database migrations
- `tests/`: server tests (`bun test`)
- `shared/`: shared runtime code and types
- `web/`: Vite + React web client
- `data/`: runtime data (`index.db`, `app-secret`, `uploads/`, `logs/`)

## Environment

The Bun runtime and package manager version is pinned in the root `.bun-version` and `package.json`.

```sh
curl -fsSL https://bun.sh/install | bash
```

## Development

Install dependencies:

```sh
bun install
```

Run server and web in dev mode:

```sh
bun run dev
```

Run them separately:

```sh
bun run dev:server
bun run dev:web
```

## Tasks

- `bun run build`: build the web frontend into `web/dist`
- `bun run start`: start the server from TypeScript source
- `bun run test`: run server tests
- `bun run lint`: lint server and web
- `bun run check-types`: type-check server and web
- `bun run format`: format server and web
- `bun run migrate`: apply database migrations without starting HTTP
- `bun run db:generate`: generate a new Drizzle migration

## Release

Run `./scripts/release.mjs` from a clean working tree to fetch tags, increment the root
package's patch version, and push a new `v` tag to `origin`. The release workflow
builds from that tag and updates package versions.

## Server

Start the server without creating an env file:

```sh
bun run dev:server
```

Startup prepares the data directories, applies database migrations, and then
starts the HTTP server. New installations generate a private key in
`data/app-secret` automatically.

The server reads its key exclusively from `data/app-secret`; environment variables
and `.env` files are not used for the key. Existing persisted keys are reused
without modification. Back up the entire `data` directory, including `app-secret`,
together with the database. If the key is missing from an existing installation,
restore it from backup.

## Database migrations

Startup applies the Drizzle migrations in `drizzle/` before business modules
load. `data/index.db` is created automatically on first start. The current
schema is defined by `src/modules/**/schema.ts` and `drizzle/0000_initial.sql`
is the baseline for a fresh database.

Run all pending migrations without starting HTTP:

```sh
bun run migrate
# In the deployed production directory (/app):
bun src/bootstrap.ts --migrate-only
```

To reset a development database, stop the server and remove `data/index.db`.

## Server files

Uploaded files are stored under `data/uploads/YYYY/MM` relative to the server
working directory. In Docker this is `/app/data/uploads`, inside the existing
`/app/data` volume. Existing flat upload records remain readable. Daily logs are
stored in `data/logs`.

All file endpoints require login. `POST /api/files/upload` requires
`file:write`, and `GET /api/files/:id` serves an uploaded file to its owner or
an administrator.

## Random picture integration

`GET /api/integration/pic/random` picks one image from the cached
`velo_files_external` table.

- `category`: `1` for 三次元 (PixiBB, 秀人网, PornPics, CosplayTele, NudeCosplay), `2` for 二次元 (Danbooru, yande.re, Gelbooru)
- `keyword`: optional search keyword
- `provider`: optional provider key or alias to filter a single provider (`pixibb`, `xiuren`, `pornpics`, `cosplaytele`, `nudecosplay`, `danbooru`, `yandere`, `gelbooru`)
- `mode`: optional; defaults to `image` (proxies the image), `json` returns metadata

Random requests now pick directly from the `velo_files_external` table. Cache rows are filled
by the provider cache jobs and store the source provider, page URL, title, tags, request
keywords, and published date; duplicate remote URLs are merged instead of inserted again.
Downloaded files are stored under `data/downloads` using the layout
`downloads/image/YYYY/MM/DD/<collection title>/<image>` with `local_path` relative to `data`;
legacy `downloads/YYYY/MM/DD/...` paths remain readable.
Per-image download status, MIME type, size, SHA-256, and path are stored in
`velo_files_external`. Random image and external gallery image requests prefer the local
file when one exists, falling back to the remote URL. Random image requests return the local
file immediately when available; otherwise they stream the remote image and save it to disk
asynchronously for later requests. Auto-update AstrBot image notifications follow the same
local-first behavior and asynchronously cache remote images after download.

`POST /api/integration/gallery/download` starts a background local download for selected
folders (`{ folders: [{ provider, seriesId }] }`), and
`GET /api/integration/gallery/download/status` returns job progress.

`GET /api/integration/pic/auto-update` returns auto-update settings, selected providers, last/next
run times, and running state. `PUT /api/integration/pic/auto-update` updates `enabled` and/or
`providers`; enabling triggers today's cache immediately. `POST /api/integration/pic/auto-update/run`
runs the selected providers now. The scheduler runs daily at 04:00 local time, re-caching the
previous two days plus today so newly published content is picked up regardless of publish time.

`POST /api/integration/pic/cache/cleanup` clears cached external files. Body `{ "mode": "all" }`
deletes every record and local file; `{ "mode": "keepRecentDays", "days": 7 }` keeps the latest
N calendar days, trims covered date ranges, and removes older local files. An optional
`provider` field restricts cleanup to a single provider. `POST /api/integration/gallery/trash` with
`{ "folders": [{ "provider", "seriesId" }] }` logically deletes selected folders by setting
`deleted_at`; hidden rows are excluded from random picks, search, stats, and the external gallery.

`GET /api/integration/pic/search` searches cached images by `keyword` (matches title, tags,
request keyword, provider, series ID, and page URL), with optional `category`, `provider`,
`page` (default `1`), and `pageSize` (default `20`, max `100`).

`GET /api/integration/pic/cache/stats` returns per-provider cached counts, local-file counts,
covered date ranges, and the latest cache job progress. `POST /api/integration/pic/cache` starts a
background date-by-date cache job with `{ provider, preset }`, where `preset` is `custom`
(with `startDate` and `endDate` as `YYYY-MM-DD`), `previousWeek`, or `previousThreeMonths`.
Cached rows store `published_at`, series information, and title, and duplicate remote URLs are
merged. Jobs process every day in the range sequentially so coverage stays continuous;
`previousWeek` and `previousThreeMonths` continue backwards from the earliest covered day.
Covered date ranges are stored as JSON in the `velo_config` row `picCacheRanges`.

`GET /api/integration/pic/providers` checks each provider with its `isAvailable()` method and returns availability status.

## Manga providers

Manga provider adapters live in `src/modules/manga/providers/` for PicACG, E-Hentai/ExHentai, and 禁漫天堂 (JMComic). Each provider is configured separately from its own card in Settings → 提供商 and stored in `velo_config` (`picacgEmail`, encrypted `picacgPassword`, `ehentaiBaseUrl`, encrypted `ehentaiCookie`, `jmcomicBaseUrl`, `jmcomicUsername`, encrypted `jmcomicPassword`, encrypted auto-managed `jmcomicCookie`). The PicACG card displays the logged-in profile username (cached in `picacgUsername`) instead of the login account; JMComic optionally logs in with username/password and reuses the stored AVS session cookie.

漫画管理页面采用设置 / 外部图库同款侧边栏布局，分为本地漫画、搜索在线和追更三个模块。本地漫画和搜索在线接口只读取磁盘或在线提供商，不读写漫画数据库表。

Provider endpoints under `/api/manga`:

- `GET /providers`: configured status for each manga provider.
- `POST /providers/:key/test`: connectivity/login test.
- `GET /search?provider=&keyword=&page=`: search a provider (`picacg`, `ehentai`, `jmcomic`), no database write.
- `GET /providers/:key/series/:id`: series metadata.
- `GET /providers/:key/series/:id/chapters`: chapter list.
- `GET /providers/:key/chapters/:id/pages`: image page list (JMComic pages include scramble metadata).
- `GET /qualities?provider=`: provider-specific download quality options (PicACG: `original/high/medium/low`; E-Hentai: `original/2560/1920/1280/800`; JMComic: `original`).
- `GET /download-info?provider=&seriesId=&quality=`: E-Hentai login status, remaining GP/Credits, required GP for the selected quality, and remaining image viewing quota from `home.php`.
- `GET /image`: proxy provider cover/page images when local proxy is enabled (`picacgLocalProxy`, `ehentaiLocalProxy`, `jmcomicLocalProxy`, default enabled).

### Local manga library

Local manga is a filesystem-only editing and organizing tool backed by configured absolute directories (`mangaLibraryRoots` config, max 50). Each root contains series directories with chapter CBZ/ZIP archives or image folders. The server derives deterministic series/chapter IDs from paths and reads `series.json` and `ComicInfo.xml` directly on demand; no local rows are written to `velo_manga` or `velo_manga_series`. Local series are never linked to online sources.

- `GET /api/manga/library/roots`, `PUT /api/manga/library/roots`: list or replace root directories (`{ "roots": ["/absolute/path"] }`).
- `POST /api/manga/library/scan`: re-read configured roots and return current series/chapter counts plus per-path errors without writing an index.
- `GET /api/manga/library?keyword=&filter=&page=&pageSize=`: list local series discovered from disk.
- `GET /api/manga/library/series?localSeriesId=`: read a local series with chapters and `ComicInfo.xml`.
- `GET /api/manga/library/cover?localSeriesId=`: read the local series cover image.
- `PUT /api/manga/library/series/metadata`: overwrite local metadata (`title`, `description`, `tags`, `authors`, `status`, `publisher`), writing `series.json` and every chapter's `ComicInfo.xml` / CBZ metadata. The editor can query online provider metadata and fill the form before saving.
- `POST /api/manga/library/series/cover`: upload a replacement cover image (`multipart/form-data` with `localSeriesId` and `file`), normalized to JPEG and written to the series `cover.jpg`.
- `GET /api/manga/library/series/structure?localSeriesId=`: inspect the local series directory layout and Komga readiness (`series.json`, cover image, chapter files, per-chapter `ComicInfo.xml`).
- `POST /api/manga/library/series/komga`: generate Komga-compatible metadata for the series, writing `series.json`, `cover.jpg` (if missing), and `ComicInfo.xml` into every chapter archive or image folder.
- `POST /api/manga/library/series/json-from-chapter`: generate `series.json` from a chapter's `ComicInfo.xml`.
- `POST /api/manga/library/series/rename-chapters`: rename archive chapters from `ComicInfo.xml` numbers.
- `GET /api/manga/library/series/organize-options`, `POST /api/manga/library/series/organize`: move a series directory under `star/<category>/<series>/`.
- `PUT /api/manga/library/chapter/:id/comicinfo`: edit a chapter's `ComicInfo.xml` in place and reorder/rename archive chapters.
- `POST /api/manga/library/chapter/:id/cover`: set the series cover from a chapter page.
- `DELETE /api/manga/library/chapter/:id`, `DELETE /api/manga/library/series`: delete the local chapter / series directory from disk.
- `POST /api/manga/library/series/quality-compare`: compare a local chapter's first-page image with a searched remote provider chapter (`localSeriesId`, `localChapterId`, `provider`, `remoteChapterId`, `quality`).
- `GET /api/manga/library/chapter/:id/pages`, `GET /api/manga/library/chapter/:id/page/:index`: preview local chapter pages from CBZ archives or image folders.

### Follow updates（追更）

追更 is the only manga module backed by `velo_manga_series` / `velo_manga`. Explicit follow/download actions store followed provider series, download chapters as Komga-compatible CBZ files under `downloads/manga/YYYY/MM/DD/<series title>/<chapter index>-<chapter title>.cbz` with `series.json` and `cover.jpg`, and run background `manga.download.series` tasks.

- `GET /api/manga/follow?keyword=&filter=&page=&pageSize=`: list followed series with local-included counts, downloaded counts and pending update state.
- `POST /api/manga/follow`: add a followed series (`{ provider, seriesId, quality? }`) after fetching provider metadata.
- `PUT /api/manga/follow/chapters`: replace the locally included chapter selection (`{ followId, chapterIds }`) for a follow; included chapters are skipped when downloading or checking updates, and remote chapters beyond the local included set set the `updatePending` badge.
- `DELETE /api/manga/follow`: remove a follow (`{ followId }`) and its managed download files.
- `POST /api/manga/follow/check-updates`: check all followed series for remote chapters not yet included locally.
- `POST /api/manga/follow/update`: start download tasks for new chapters (`{ items: [{ followId, chapterIds? }] }`).
- `POST /api/manga/follow/download`: download selected or all undownloaded chapters (`{ followId, quality?, chapterIds? }`) or add and download in one step (`{ provider, seriesId, quality, chapterIds? }`); `chapterIds` supports partial downloads.

## Permissions

Roles can grant `file:read` and `file:write`. The built-in `admin` role has
administrator access; it is not grantable as an ordinary permission.

Run the server tests with:

```sh
bun run test
```

Tests create and remove their own temporary database and files, without accessing development data.

## Docker

The Docker image builds the frontend and keeps the same layout as the repository:
server files at `/app`, built frontend in `/app/web`, production dependencies in
`/app/node_modules`, and `/app/data` as a volume. The server runs
`bun src/bootstrap.ts` directly without a separate build step.

## Email configuration

Administrators can configure the outgoing mail account in Settings → 提供商 → 邮件服务. The configuration is stored in `velo_config` under `mailHost`, `mailPort`, `mailSecure`, `mailUser`, `mailPassword`, `mailFrom`, and `mailFromName`; `mailPassword` is encrypted at rest. AstrBot is exposed as a standalone SDK in `src/libs/astrbot` (`AstrBotClient`, `HttpClient`, and
per-domain API classes such as `SystemAPI`, `ConfigProfilesAPI`, `BotsAPI`, `ProvidersAPI`,
`ChatAPI`, `ImAPI`, `FilesAPI`, `PluginsAPI`, `McpAPI`, `SkillsAPI`, `PersonasAPI`,
`SessionsAPI`, `ConversationsAPI`, `T2iAPI`, `AgentConfigsAPI`). It covers all 247 operations in
AstrBot OpenAPI v1, with Velo provider integration kept in `src/modules/astrbot`. It can be configured
under Settings → 提供商 → AstrBot with `astrbotBaseUrl`, the encrypted `astrbotApiKey` (sent
as the `X-API-Key` header), and `astrbotRecipient` (the target UMO for automatic-update
notification messages). `GET /api/astrbot/status` reports connection status, and
`POST /api/astrbot/test` tests the OpenAPI v1 endpoint without saving. The auto-update card
supports both email notifications (`autoUpdateMailNotify`) and AstrBot message notifications
(`autoUpdateMessageNotify`); when message notifications are enabled, Velo first sends the update
result summary to `astrbotRecipient`, then picks up to 5 random new images from the run's date
range, uploads them to AstrBot, and sends them as an image-only message. Pushed image row IDs are
recorded in `autoUpdateMessageSentImages` (latest 35 IDs retained) so later daily pushes avoid
duplicates. Download, upload,
send, and auto-update failures also send failure messages to the recipient when possible.

CloudFlare ImgBed is exposed as a standalone SDK in `src/libs/cloudflare-image`
(`CloudflareImageClient`, `HttpClient`, `UploaderAPI`, and per-domain API classes such as
`UploadAPI`, `FilesAPI`, `DeleteAPI`, `MoveAPI`, `ListAPI`, `RandomAPI`, `TokensAPI`,
`ChannelsAPI`, and `WebDavAPI`). It covers upload (normal, chunked, and HuggingFace direct
upload), file reading, delete, move, list, random image, API Token management, channel list,
and WebDAV operations. `UploaderAPI` follows the OpenList Cloudflare ImgBed driver: files
smaller than 20MB use a randomly selected configured small channel; large files use the
configured large channel type (`huggingface` direct upload or `telegram`/`cfr2`/`s3`/`discord`
chunked upload, falling back to normal upload when empty). The Velo provider integration lives
in `src/modules/cloudflare-image`. It can be configured under Settings → 提供商 → Cloudflare Image
with `cloudflareImageBaseUrl`, the encrypted `cloudflareImageApiToken`,
`cloudflareImageUploadFolder`, `cloudflareImageSmallChannelName` (multiple channel names
separated by newlines or commas), `cloudflareImageLargeChannelName`,
`cloudflareImageLargeChannelType`, and `cloudflareImageUploadThread`; `GET /api/cloudflare-image/status` reports connection status,
and `POST /api/cloudflare-image/test` tests a site address and API Token without saving.

Mail is sent with `nodemailer`; mail configuration can be read via `getMailConfig()` in `src/modules/mail/config.ts`.
