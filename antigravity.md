# CineWave Providers — Project Documentation (`antigravity.md`)

> Auto-generated comprehensive map of `cinewave-providers` (`d:\Downloads\vega-providers-main`), grounded in source files and the `graphify-out/` AST + semantic knowledge graph (2,883 nodes · 7,310 edges · 197 communities).

> **Rename Note (CineWave):** Internal branding, provider ID (`providers/cinewave/`), build headers (`// @cinewave-provider`, `// @cinewave-version`), cache/kvStore/DOM keys, skill path (`.agents/skills/create-cinewave-provider/`), extractor (`providers/extractors/cinewavedrive.ts`), and tests have been renamed to **CineWave**. External upstream URLs (`gitmcp.io/Zenda-Cross/vega-app`, `vega.8man.in`, `vega-app.in`) and third-party streaming site selectors (`vegamoviez.im`, `VegaMovies`, `a[href*='vegadrive']`, `"vegas"`) were preserved so links and scrapers stay functional; repository URLs (`urls.json`, jsDelivr icons, NSFW manifest link) now point to `DarkLord8750/cinewave-providers`.

---

## 1. What This Project Is

**CineWave Providers** is the official-style extension/scraper repository for the **CineWave App** (React Native / Android / Android TV / desktop media client). Each **provider** lives in its own folder under `providers/<id>/` and implements scraping/API logic to return catalogs, posts, search results, metadata, dynamic episode lists, and playable stream URLs (including optional subtitles, skip timings, previews, and DRM configs).

### Runtime Sandbox & Execution Model
Providers execute inside a strict, isolated JavaScript sandbox (Web Worker / JavaScriptCore) inside the CineWave App:
- **No third-party npm packages** at runtime inside provider code (each module is bundled standalone with `esbuild`).
- **No Node.js built-ins** (`fs`, `path`, `child_process`, etc.) — `build-bundled.js` even strips `require('node:...')` to `{}`.
- **Injected `providerContext` only**: `axios`, `cheerio`, `commonHeaders`, `openWebView` (for WAF/login WebView solving), `kvStore` (persistent per-provider key-value storage), and optional `getCookies`.
- **Single-file independent bundles**: Each of `catalog.ts`, `posts.ts`, `meta.ts`, `stream.ts`, `episodes.ts`, and `settings.ts` is bundled separately into `dist/<provider>/<module>.js` (CommonJS, ES2015 target, Terser-minified with `mangle: false`, stamped with `// @cinewave-provider <id>` and `// @cinewave-version <version>` headers).

### Data Execution Flow

```mermaid
flowchart LR
    M["manifest.json / manifest-nsfw.json"] --> C["catalog.ts (catalog, genres)"]
    C --> P["posts.ts (getPosts / getSearchPosts)"]
    P --> D["getDetails() (optional, catalog-only)"]
    P --> MT["meta.ts (getMeta -> Info + linkList)"]
    MT -->|directLinks| S["stream.ts (getStream -> Stream[])"]
    MT -->|episodesLink| E["episodes.ts (getEpisodes -> EpisodeLink[])"]
    E --> S
    ST["settings.ts (getSettingsSchema, onSettingsAction)"] -.->|kvStore| P & MT & E & S
    U["urls.json via getBaseUrl()"] -.-> P & MT & E & S
```

### Summary Metrics (Verified on Disk)
| Category | Count |
| --- | ---: |
| Main manifest entries (`manifest.json`) | 78 (49 enabled, 29 disabled) |
| NSFW manifest entries (`manifest-nsfw.json`) | 91 (91 enabled, 0 disabled) |
| Provider folders (`providers/<id>/`, excl. `extractors/`) | 78 (SFW only, matched to `manifest.json`) |
| NSFW provider folders (`provider-nsfw/<id>/`, excl. `extractors/`) | 91 (matched to `manifest-nsfw.json`) |
| Shared core modules (`providers/*.ts`) | 15 (`cxxxCommon.ts` moved to `provider-nsfw/`) |
| Shared extractors (`providers/extractors/*.ts`) | 19 (`cxxxEmbeds.ts` moved to `provider-nsfw/extractors/`) |
| Dynamic URL registry entries (`urls.json`) | 54 |
| Test files (`tests/`) | 48 |
| Brand icon assets (`assets/`) | 51 |
| Built bundles (`dist/`) | 75 provider dirs + `headers.js` + `providerContext.js` |

---

## 2. Root Files & Configuration

| File | Size / Lines | What It Is & How It Works |
| --- | --- | --- |
| `package.json` | 44 lines | CommonJS npm manifest (`cinewave-providers` v1.0.0). Defines scripts: `build` (`node build-bundled.js`), `build:dev` (unminified via `SKIP_MINIFY=true`), `dev` (`dev-server.js`), `auto` (`auto-dev.js`), `test` (`tests/test-providers.js`), `test:provider` (`tests/test-provider.js`), `test:unit` (builds then runs 4 fixed `node --test` suites: `internetArchive`, `internetArchive-links`, `extraflix`, `netMirror-verify`), `watch` / `watch:dev` / `dev:auto` / `start`. Key runtime/test deps: `axios`, `cheerio`, `curl-cffi-node`, `tls-impersonate`, `zod`; devDeps: `esbuild`, `terser`, `typescript`, `express`, `cors`, `nodemon`, `concurrently`, `cross-env`, `playwright-core`. |
| `package-lock.json` | ~115 KB | Locked npm dependency tree. |
| `tsconfig.json` | 14 lines | TypeScript compiler config: `target: "es2015"`, `module: "commonjs"`, `rootDir: "./providers"`, `outDir: "./dist"`, `strict: true`, `esModuleInterop: true`, `skipLibCheck: true`, `forceConsistentCasingInFileNames: true`. Used for type-checking (`npx tsc --noEmit`); actual bundling uses `esbuild`. |
| `build-bundled.js` | 251 lines | Primary build script. Reads `manifest.json` and `manifest-nsfw.json`, validates provider headers via `provider-build-metadata.js` before clearing `dist/`, bundles shared `headers.ts` & `providerContext.ts`, then bundles all 6 module names (`catalog`, `posts`, `meta`, `stream`, `episodes`, `settings`) per provider directory with `esbuild` (`platform: "node"`, `format: "cjs"`, `target: "es2015"`, `treeShaking: true`, `keepNames: true`). Replaces `require('node:...')` with `{}`, rewrites `__toCommonJS` / `__export` into explicit `exports.<name> = <local>` assignments for React Native compatibility, optionally minifies with `terser` (`mangle: false`, comments stripped), and prepends the `@vega-provider` / `@cinewave-version` header **after** minification. |
| `provider-build-metadata.js` | 21 lines | Exports `createProviderHeader(entry)` (validates safe ID/version chars and emits `// @cinewave-provider <id>\n// @cinewave-version <version>\n`) and `extractManifestProviders(parsed)` (supports array or `{ providers }` manifest shape, skipping `{ type: "source" }` header rows without `value`). |
| `dev-server.js` | 188 lines | Express local test server on port `3001` with wildcard CORS for loading bundles on a mobile device over LAN. Routes: `GET /manifest.json`, `GET /dist/:provider/:file`, `POST /build` (runs `npm run build:dev`), `GET /status`, `GET /providers`, `GET /health`. **Known bug:** `getBuildTime()` references `this.rootDir` instead of `this.currentDir` (line 142), which throws when `GET /status` is hit. |
| `auto-dev.js` | 215 lines | Orchestrator CLI (`npm run auto`). Verifies required dev packages, runs initial `npm run build:dev`, starts `npx nodemon` watcher on `providers/`, then starts `dev-server.js` after 2s. Handles `SIGINT`/`SIGTERM` cleanly. |
| `nodemon.json` | 16 lines | Watches `providers/` for `.ts` changes (ignoring `node_modules`, `dist`, `*.test.ts`), debounces `1000ms`, runs `npm run build:dev`. |
| `manifest.json` | 630 lines | Registry for 72 main providers (plus 1 `{ type: "source", name: "Zenda-Cross" }` header). Fields per entry: `display_name`, `value` (folder ID), `version`, `icon` (jsDelivr CDN URL to `assets/`), `type` (`global`/`india`/`english`/`anime`/`italy`), `disabled`, optional `hasSettings`, `moduleVersionHeader`, `capabilities`, `linkIdentity` (e.g., `animesub`). |
| `manifest-nsfw.json` | 34 lines | Separate registry for 3 adult providers (`missav`, `xhamster`, `pornhub`), each setting `"adult": true` (plus 1 source header `"Zenda-Cross (NSFW)"`). |
| `urls.json` | 214 lines | Live mutable base-URL registry (53 entries mapping keys like `CineWave`, `Moviesmod`, `hdhub`, `nfMirror`, `aniDream`, `ExtraFlix`, etc. to `{ name, url }`). Read at runtime from GitHub raw URL by `providers/getBaseUrl.ts` and updated daily by `.github/workflows/check-urls.yml`. |
| `README.md` | 38 lines | Project overview with CineWave install badges (main & NSFW manifests), donation badge, DMCA notice, and links to docs/skills. |
| `AGENTS.md` | ~260 lines | Strict AI-agent rules for creating/editing CineWave providers: directory layout, exact API signatures, `LinkList` rules, sandbox restrictions, execution order, error handling, CLI testing, bundling, `settings.ts` (including action buttons), and `kvStore` usage. |
| `.gitignore` | 4 lines | Ignores `node_modules/`, `build/`, `*.log`, `*.env`. (Note: `dist/` is tracked / not ignored; `graphify-out/` is also not ignored.) |
| `antigravity.md` | this file | Full repository map and architecture reference. |

---

## 3. Documentation, Tooling & CI Directories

### `docs/` (3 files)
| File | Lines | Purpose |
| --- | --- | --- |
| `docs/hold-to-preview.md` | 25 | Specification for optional `Post.preview` (`url`, `type: "video" \| "gif" \| "image"`, `headers`) and legacy `previewVideo`/`previewGif`/`previewHeaders` for hold-to-preview on Home/Search cards. |
| `docs/provider-capabilities.md` | 180 | Specification for optional manifest `capabilities` (`"catalog"`, `"stream"`, `"search"`), single-file catalog-only extensions (`getPosts`, `getDetails`, `getSearchPosts` in `catalog.ts`), manifest `linkIdentity` for matching legacy saved JSON links, configurable catalog `filters`/`customFilters`, and Feed hero enrichment priority. |
| `docs/provider-drm.md` | 66 | Specification for JSON-serializable `Stream.drm`: inline ClearKey (`type: "clearkey"`, `clearKeys: { [hexKid]: hexKey }`, Android/Android TV Media3 only) and license-server DRM (`widevine`, `playready`, `clearkey`, `fairplay` with separate `drm.headers`). Notes DRM is excluded from downloads/casting. |

### `.github/` (3 files)
| File | Lines | Purpose |
| --- | --- | --- |
| `.github/scripts/url-checker.js` | 147 | Iterates all entries in `urls.json`, follows up to 5 redirects (10s timeout), detects origin changes, rewrites `urls.json`, and prints `### UPDATED_PROVIDERS_START ###` ... `### UPDATED_PROVIDERS_END ###` pipe-delimited diffs. |
| `.github/workflows/check-urls.yml` | 89 | Runs daily at `00:00 UTC` (plus manual dispatch). Executes `url-checker.js`, commits/pushes updated `urls.json` with `[skip ci]`, and posts a Discord webhook embed if `DISCORD_WEBHOOK` secret is set. |
| `.github/workflows/test-providers.yml` | 29 | Runs daily at `00:00 UTC` (plus manual dispatch). Runs `npm ci \|\| npm install`, `npm run build`, and `npm test` (integration test runner). |

### `.agents/` (3 files)
| File | Lines | Purpose |
| --- | --- | --- |
| `.agents/skills/create-cinewave-provider/SKILL.md` | 51 | Step-by-step skill guide for creating, porting, or updating CineWave providers, registering in manifests, reusing shared helpers/extractors, building, and verifying. |
| `.agents/skills/create-cinewave-provider/agents/openai.yaml` | 4 | UI metadata (`display_name`, `short_description`, `default_prompt`) for the skill. |
| `.agents/skills/create-cinewave-provider/scripts/check-provider.cjs` | 80 | Static bundle checker: verifies unique manifest entry across both manifests, `adult: true` for NSFW, exact `@vega-provider`/`@cinewave-version` header stamps, source-vs-bundle parity, capability-required exports, and `hasSettings` parity with `settings.ts` without executing handlers. |

### `.vscode/` (2 files)
| File | Lines | Purpose |
| --- | --- | --- |
| `.vscode/mcp.json` | 7 | Configures the `cinewave-app` MCP server pointing to `https://gitmcp.io/Zenda-Cross/vega-app`. |
| `.vscode/tasks.json` | 12 | Default VS Code build task (`npx tsc --init`). |

### `assets/` (50 files)
PNG, JPG, and WebP provider icons referenced by `manifest.json` via jsDelivr CDN URLs:
`1cinevood.png`, `1flex.png`, `4khdhub.png`, `Joya9tv.png`, `aniDream.png`, `anikoto.png`, `animesalt.png`, `animeworld.png`, `autoEmbed.png`, `castle.png`, `cinefreak.png`, `cncverse.png`, `disneyMirror.webp`, `dramacool.png`, `drive.png`, `durbinLive-square.jpg`, `durbinLive.jpg`, `eonMovies.png`, `everything.png`, `extraflix.png`, `gokuHD.png`, `hdhub4u.png`, `internetArchive.png`, `kartoons.png`, `katmovies.png`, `kickAssAnime.png`, `kissKh.png`, `kmMovies.png`, `liveTgTv.jpg`, `liveTv.png`, `luxMovies.png`, `mod.png`, `movieBoxWeb.png`, `movielinkdb.png`, `movies4u.png`, `moviezwap.png`, `multi.png`, `mxplayer.png`, `netflixMirror.webp`, `piratexplay.png`, `primeMirror.webp`, `rareanimes.png`, `showbox.png`, `topmovies.png`, `torrentio.png`, `uhd.webp`, `cinewave.png`, `world4u.png`, `youtube.png`, `zeefliz.jpg`.

### `dist/`
Compiled output generated by `npm run build` (`build-bundled.js`). Contains 75 provider subdirectories (each holding compiled `<module>.js` bundles with version stamp headers) plus root `dist/headers.js` and `dist/providerContext.js`.

### `graphify-out/`
Generated knowledge graph artifacts:
- `graph.json` — raw NetworkX-compatible graph (2,883 nodes, 7,313 edges, 214 communities with curated labels).
- `GRAPH_REPORT.md` — audit report with God Nodes, surprising connections, communities, and suggested questions.
- `graph.html` — interactive browser visualization (full graph, since 2,883 nodes ≤ 5,000 threshold).
- `manifest.json` — incremental scan manifest for future `graphify --update`.
- `cost.json` — cumulative token cost tracker (0 input / 0 output tokens for this run).

---

## 4. Shared Core Modules (`providers/*.ts`)

These 11 TypeScript files live directly under `providers/` and are imported by providers (and bundled inline into each module by `esbuild`).

| File | Lines | Key Exports | What It Does & How It Works |
| --- | ---: | --- | --- |
| `providers/types.ts` | 375 | `Post`, `PostPreview`, `PostExternalIds`, `ProviderCapability`, `TextTracks`, `SkipInterval`, `StreamDrm`, `Stream`, `Info`, `EpisodeLink`, `Link`, `Catalog`, `CatalogFilterConfig`, `CatalogCustomFilter`, `ProviderDetails`, `CatalogList`, `ProviderType`, `OpenWebViewOptions`, `OpenWebViewResult`, `ProviderKvStore`, `SettingsField`, `SettingsButtonField`, `ProviderContext`, `Content` | Single source of truth for all provider contracts, return types, filter definitions, settings schemas, DRM config, and sandbox context. Highest-connectivity God Node (`ProviderContext`: 332 edges). |
| `providers/providerContext.ts` | 146 | `providerContext` | Node/local-runtime context shim that hijacks `axios.defaults.adapter` and `global.fetch` through `curl-cffi-node` (`impersonate: "chrome120"`, `verify: false`) with manual brotli/gzip/deflate decompression via `zlib`. **Note:** exports `{ axios, Aes: null, commonHeaders: headers, cheerio }` (omits `openWebView` and `kvStore`; tests use `tests/provider-test-context.js` instead). |
| `providers/headers.ts` | 19 | `headers` | Default desktop Chrome 131 navigation headers (`User-Agent`, `Accept`, `Accept-Language`, `sec-ch-ua*`, `Sec-Fetch-*`, `Upgrade-Insecure-Requests`, `Cache-Control`). |
| `providers/http.ts` | ~96 | `DEFAULT_REQUEST_TIMEOUT_MS`, `getApiHeaders`, `stripBom`, `safeJsonParse`, `isCloudflareChallenge`, `redactUrl`, `mapWithConcurrency` | Shared API headers (without navigation `Sec-Fetch-*`), BOM-safe JSON parsing, Cloudflare challenge detection, credential/query redaction, and bounded async concurrency. |
| `providers/html.ts` | ~36 | `toAbsoluteUrl`, `parseYear`, `extractImdbId`, `dedupePosts` | Shared URL normalization, year/IMDb extraction, and post deduplication by stable `id`/`link`. |
| `providers/getBaseUrl.ts` | 82 | `getBaseUrl` | Fetches `urls.json` from GitHub raw (`raw.githubusercontent.com/DarkLord8750/cinewave-providers/refs/heads/main/urls.json`) with a 1-hour TTL cache stored on `providerGlobal.__cinewaveProviderBaseUrlCache__` (or `globalThis`), request deduplication, and stale-cache fallback on failure. |
| `providers/providerErrors.ts` | 29 | `throwProviderError` | Normalizes provider errors into `<provider> <operation> failed: HTTP <status> | URL <url> | <message>`. Second most connected God Node (259 edges). |
| `providers/tracking.ts` | 189 | `toValidSeason`, `toValidEpisode`, `extractConfidentSeason`, `extractConfidentEpisode`, `withEpisodeTracking`, `annotateEpisodeLinks`, `annotateLinkList` | Conservative regex parser for single unambiguous season (`0–999`, preserving season 0) and episode (`1–9999`) numbers while rejecting multi-season ranges, batch/zip packs, fractional episodes, years (`1900–2100`), and common resolutions (`360–2160`). |
| `providers/formatSeasonLinks.ts` | 34 | `formatSeasonTitle`, `formatSeasonLinks` | Reformats messy release headings into clean bullet-separated titles (`Season 1 • EP 1–8 • 1080p • WEB-DL • DDP 5.1 • x265 • 1.2 GB/episode`) while preserving unrecognized details and original link data. |
| `providers/getCinemetaMeta.ts` | 296 | `getCinemetaMeta`, `applyCinemetaMeta`, `getCinemetaSeason`, `addCinemetaContext`, `readCinemetaContext`, `formatEpisodeTitle`, `getEpisodeNumber`, `enrichCinemetaEpisodes`, `CinemetaMeta`, `CinemetaVideo` | Fetches series/movie metadata from `v3-cinemeta.strem.io/meta/...json`, resolves TMDb IDs to IMDb IDs via TMDb `/external_ids`, caches in `providerGlobal.__cinewaveCinemetaCache__`, passes `{ imdbId, season }` through URL hash (`#cinemetaMeta=...`) to `episodes.ts`, and enriches episode thumbnails/descriptions only on unambiguous 1-to-1 matches. |
| `providers/aniskip.ts` | 341 | `resolveMalIdFromKitsu`, `resolveKitsuIdFromMal`, `resolveMalIdFromTitle`, `fetchAniSkipTimings`, `fetchAnimeSkipTimings`, `enrichAnimeEpisodesWithSkipTimings` | Maps Kitsu/MAL/title IDs via Kitsu Edge API (`kitsu.io/api/edge/...`), fetches OP/ED/recap skip intervals from `api.aniskip.com/v2/skip-times/...`, caches on `providerGlobal.__cinewaveAniSkipCache__`, and falls back to `theintrodb.ts` when IMDb ID + season are available. |
| `providers/theintrodb.ts` | 192 | `fetchTheIntroDbSkipTimings`, `enrichEpisodesWithSkipTimings`, `TheIntroDbParams` | Queries `api.theintrodb.org/v2/media` by `imdb_id`/`tmdb_id`, `season`, and `episode`; converts `start_ms`/`end_ms` to seconds (`SkipInterval[]`) for Intro, Recap, Credits, and Preview. Caches on `providerGlobal.__cinewaveTheIntroDbCache__`. |
| `providers/netMirrorCommon.ts` | 2,474 | `getNetMirrorBaseUrl`, `getNetMirrorMobileHeaders`, `mergeCookieHeaders`, `stripNetMirrorManagedCookies`, `isCloudflareChallenge`, `extractNetMirrorVerifyConfig`, `netMirrorRequest`, `unlockNetMirrorMobileSession`, `getNetMirrorCookie`, `resolveNewTvApiBase`, `getPosterUrl`, `getEpisodePosterUrl`, `netMirrorSearch`, `getCachedHomeTrays`, `netMirrorGetPosts`, `netMirrorGetMeta`, `netMirrorGetEpisodes`, `netMirrorGetStream`, `NetMirrorOtt`, `DEFAULT_NETMIRROR_BASE_URL`, `NETMIRROR_APP_UA` | Complete shared engine powering `netflixMirror` (`ott=""`), `primeMirror` (`ott="pv"`), and `disneyMirror` (`ott="hs"`). Handles dynamic domain discovery via `mobiledetects.*`/`mobidetect.*`, cross-origin redirect healing, Cloudflare challenge detection & WebView solving, `t_hash_t` cookie verification polling (`userver` + `verify2.php`), home tray caching, search, metadata, episodes, and HLS stream/subtitle extraction. |

---

## 5. Shared Extractors (`providers/extractors/*.ts`)

18 reusable host/embed extractors. Providers import only what they need; `esbuild` bundles them inline per provider module.

| Extractor | Lines | Exports | Used By |
| --- | ---: | --- | --- |
| `hubcloud.ts` | 478 | `hubcloudExtractor` | `1cinevood`, `4khdhub`, `Joya9tv`, `cinefreak`, `cinemaLuxe`, `drive`, `eonMovies`, `extraflix`, `hdhub4u`, `katMovieFix`, `katmovies`, `kmMovies`, `luxMovies`, `mkvDrama`, `mod`, `movielinkdb`, `movies4u`, `rareanimes`, `skyMovieHD`, `topmovies`, `uhd`, `cinewave`, `zeefliz` (23 providers) |
| `gdflix.ts` | 217 | `gdflixExtractor` | `Joya9tv`, `cinemaLuxe`, `drive`, `filmyfly`, `katmovies`, `mkvDrama`, `mod`, `topmovies`, `uhd`, `zeefliz` (10 providers) |
| `gofile.ts` | 174 | `gofileExtractor` | `kmMovies`, `mkvDrama`, `protonMovies` |
| `abbasy.ts` | 316 | `abyssExtractor`, `getAbyssStream`, `hubcloudExtractor` | `animesalt`, `animeworld` |
| `flixcloud.ts` | 469 | `FLIXCLOUD_BASE_URL`, `FlixCloudDownloadMetadata`, `FlixCloudResolvedMkv`, `decodeFlixCloudDevalue`, `normalizeQuality`, `parseLastProgressEvent`, `resolveFlixCloudMkv` | `aniDream`, `animesalt` |
| `zcloud.ts` | 346 | `zcloudExtractor` | `cinefreak`, `zeefliz` |
| `zypter.ts` | 92 | `zypterExtractor`, `getZephyrFlickStream` | `animesalt`, `animeworld` |
| `cinejoy.ts` | 673 | `extractCinejoyStreams` | `autoEmbed` |
| `movy.ts` | 344 | `extractMovyStreams` | `autoEmbed` |
| `st111477.ts` | 66 | `extractSt111477Streams` | `autoEmbed` |
| `vidstuck.ts` | 1,107 | `extractVidstuckStreams` (includes inline AES/MD5 crypto) | `autoEmbed` |
| `cineverse.ts` | 260 | `cineverseExtractor`, `getCineverseStream` | `multi` |
| `iqst.ts` | 538 | `iqstExtractor`, `getIqstStream` | `multi` |
| `vidbolt.ts` | 324 | `vidboltExtractor`, `getVidboltStream` | `multi` |
| `supeVideo.ts` | 41 | `superVideoExtractor` | `guardahd` |
| `cinewavedrive.ts` | 149 | `cinewavedriveExtractor` | `cinewave` |
| `buzzheavier.ts` | 52 | `buzzheavierExtractor` | *(unused currently)* |
| `transferit.ts` | 45 | `transferitExtractor` | *(unused currently)* |

---

## 6. Providers Catalog (`providers/<id>/` — All 75 Providers)

Standard provider files: `catalog.ts` (categories/genres), `posts.ts` (listings & search), `meta.ts` (details & `linkList`), `episodes.ts` (optional dynamic season fetch), `stream.ts` (final media URLs), `settings.ts` (optional Provider Manager UI). Additional provider-specific helper files are noted inline.

### A. Main Manifest — Enabled Providers (43)

| ID (`providers/<id>/`) | Display Name | Ver | Type | Flags | Files (line counts) | Extractors / Key Notes |
| --- | --- | --- | --- | --- | --- | --- |
| `1cinevood` | Cinewood | 1.39 | global | settings | `catalog(4)`, `episodes(155)`, `helper(84)`, `meta(256)`, `posts(135)`, `settings(43)`, `stream(74)` | `hubcloud`, Cinemeta, IntroDB, `urls:1cinevood` |
| `1flex` | 1Flex | 1.1.3 | global | — | `catalog(36)`, `crypto(1093)`, `episodes(82)`, `makimaJs(3102)`, `meta(134)`, `posts(118)`, `probe(189)`, `stream(269)`, `vidy(377)` | TMDb-style `/discover/*` catalog; custom WASM/JS runtime (`makimaJs.ts`), stream crypto/session cache (`crypto.ts`), `vidy.ts` & `probe.ts` |
| `4khdhub` | 4khdHub | 2.22 | global | settings | `catalog(21)`, `meta(104)`, `posts(95)`, `settings(35)`, `stream(218)` | `hubcloud`, `formatSeasonLinks`, `urls:4khdhub` |
| `aniDream` | AniDream | 1.7 | anime | hdr | `catalog(52)`, `client(357)`, `episodes(35)`, `flixcloud(2)`, `meta(117)`, `posts(160)`, `seroval(252)`, `stream(308)` | RPC server-fn client (`client.ts`), custom `seroval.ts` codec, `flixcloud` re-export, `urls:aniDream` |
| `anikoto` | Anikoto | 2.4 | anime | — | `catalog(54)`, `meta(287)`, `posts(132)`, `settings(19)`, `stream(843)` | Anime streaming scraper (`settings.ts` exists though manifest omits `hasSettings`) |
| `animesalt` | AnimeSalt | 1.4 | anime | settings | `catalog(15)`, `episodes(230)`, `meta(166)`, `posts(245)`, `settings(58)`, `shared(227)`, `stream(582)` | `abbasy`, `flixcloud`, `zypter`, `shared.ts`, `urls:animesalt` |
| `animesub` | AnimeSub+ | 2.0 | anime | settings, `linkIdentity` | `catalog(78)`, `meta(355)`, `posts(315)`, `settings(96)`, `stream(774)` | MAL/Kitsu catalogs, `aniskip`, Cinemeta, IntroDB; declares `linkIdentity` (`mal:` / `kitsu:`) |
| `animeworld` | AnimeWorld | 1.1 | anime | settings | `catalog(10)`, `episodes(246)`, `meta(135)`, `posts(156)`, `settings(58)`, `stream(132)` | `abbasy`, `zypter`, `urls:animeworld` |
| `autoEmbed` | MultiStream | 3.13 | global | settings | `catalog(21)`, `meta(141)`, `posts(119)`, `settings(34)`, `stream(231)` | Aggregator using `cinejoy`, `movy`, `st111477`, `vidstuck`, Cinemeta, IntroDB |
| `castle` | Castle TV | 1.3 | global | — | `castleCore(426)`, `catalog(6)`, `episodes(42)`, `meta(102)`, `posts(115)`, `stream(92)` | Custom AES-128-CBC API core (`castleCore.ts`), `urls:castle` |
| `cncverse` | CNCVerse | 1.10 | global | settings | `bridge(600)`, `catalog(66)`, `episodes(45)`, `meta(142)`, `posts(301)`, `settings(109)`, `stream(89)` | Per-user Stremio-style CNCVerse Bridge client (`bridge.ts`); WebView setup flow auto-captures `currentManifestUrl` |
| `disneyMirror` | DisneyMirror | 2.8 | global | settings | `catalog(21)`, `episodes(17)`, `meta(17)`, `posts(49)`, `settings(29)`, `stream(26)` | Thin wrapper over `netMirrorCommon.ts` (`ott="hs"`) |
| `dramacool` | DramaCool | 1.5 | global | — | `aes(225)`, `catalog(11)`, `meta(208)`, `posts(150)`, `stream(213)` | Inline AES helper (`aes.ts`), `urls:dramacool` / `urls:asianc` |
| `drive` | MoviesDrive | 2.32 | global | settings | `catalog(62)`, `episodes(181)`, `meta(187)`, `posts(183)`, `settings(43)`, `stream(97)` | `gdflix`, `hubcloud`, Cinemeta, IntroDB, `urls:drive` |
| `eonMovies` | EonMovies | 1.19 | global | settings | `catalog(11)`, `meta(96)`, `posts(86)`, `settings(35)`, `stream(665)` | `hubcloud`, `formatSeasonLinks` |
| `extraflix` | ExtraFlix | 1.1 | global | hdr | `catalog(82)`, `meta(284)`, `posts(224)`, `stream(340)` | `hubcloud`, `getBaseUrl` |
| `gokuHD` | GokuHD | 1.8 | global | — | `catalog(17)`, `episodes(2)`, `meta(142)`, `posts(156)`, `stream(66)` | Re-exports `../cinewave/episodes` & `../cinewave/stream` |
| `hdhub4u` | HdHub4u | 2.31 | global | settings | `catalog(62)`, `meta(194)`, `posts(134)`, `settings(51)`, `stream(226)` | `hubcloud`, Cinemeta, IntroDB, `formatSeasonLinks`, `urls:hdhub` |
| `hdplay4u` | HDPlay4u | 1.0 | india | hdr | `catalog`, `meta`, `posts`, `stream` | Public HTML catalog + `/api/search.php` JSON + `window.__PA_PLAY__` public metadata (never touches gated `k` v2 PoW blob) + Cinemeta/IntroDB; `stream.ts` re-exports `../autoEmbed/stream` by IMDb/TMDB ID (`urls:hdplay4u`) |
| `internetArchive` | Internet Archive | 1.2 | global | settings, hdr | `api(308)`, `catalog(46)`, `meta(98)`, `posts(72)`, `settings(51)`, `stream(105)` | Standalone `archive.org` API client (`api.ts`) with license & sort settings |
| `kartoons` | Kartoons | 1.12 | anime | settings | `catalog(22)`, `episodes(114)`, `headers(175)`, `meta(169)`, `posts(42)`, `settings(16)`, `stream(431)` | Custom auth/header helper (`headers.ts`) |
| `kartoons2` | Kartoons2 | 1.02 | anime | — | `catalog(10)`, `episodes(73)`, `meta(149)`, `posts(148)`, `stream(181)` | Alternate Kartoons scraper |
| `katmovies` | KatMoviesHd | 1.41 | global | settings | `catalog(58)`, `episodes(271)`, `meta(322)`, `posts(178)`, `settings(43)`, `stream(225)` | `gdflix`, `hubcloud`, Cinemeta, IntroDB, `urls:kat` |
| `kickAssAnime` | KickAssAnime | 1.7 | anime | — | `baseUrl(99)`, `catalog(31)`, `meta(139)`, `posts(118)`, `stream(233)` | Dynamic domain resolver (`baseUrl.ts`), `urls:kickAssAnime` |
| `kissKh` | KissKh | 1.6 | english | — | `catalog(21)`, `keyGenerator(278)`, `meta(74)`, `posts(87)`, `stream(208)` | Custom request key/signature generator (`keyGenerator.ts`), `urls:kissKh` |
| `liveTv` | Live TV | 1.1 | global | hdr | `catalog(48)`, `crypto(370)`, `m3u(311)`, `meta(40)`, `posts(62)`, `sources(608)`, `stream(152)` | Aggregates multiple M3U/JSON live TV feeds (PlutoTV, iptv-org, TVGarden, FanCode, Playbox, Dangal, SunXT, Sony, Clown) with AES decryption (`crypto.ts`) & inline ClearKey DRM parsing (`m3u.ts`) |
| `luxMovies` | RogMovies | 2.38 | india | settings | `catalog(102)`, `episodes(112)`, `meta(344)`, `posts(177)`, `settings(43)`, `stream(126)` | `hubcloud`, Cinemeta, IntroDB, `urls:lux` |
| `mod` | MoviesMod | 2.16 | global | — | `catalog(86)`, `episodes(63)`, `meta(93)`, `posts(102)`, `request(49)`, `stream(608)` | `gdflix`, `hubcloud`, WAF-aware `request.ts`, `urls:Moviesmod` |
| `movieBoxWeb` | MovieBox Web | 2.17 | global | settings | `catalog(8)`, `episodes(68)`, `meta(143)`, `playCrypto(810)`, `posts(237)`, `settings(51)`, `stream(426)`, `utils(213)` | Inline AES-256-GCM playback crypto (`playCrypto.ts`), session utils (`utils.ts`) |
| `movielinkdb` | MovieLinkBD | 1.04 | india | — | `catalog(7)`, `episodes(274)`, `meta(406)`, `posts(167)`, `stream(477)` | `hubcloud`, `urls:movielinkbd` / `urls:movielinkdb` |
| `movies4u` | Movies4U | 1.34 | global | settings | `catalog(11)`, `episodes(167)`, `meta(214)`, `posts(215)`, `settings(43)`, `stream(225)` | `hubcloud`, Cinemeta, IntroDB, `urls:movies4u` |
| `moviezwap` | MoviezWap | 1.4 | india | — | `catalog(21)`, `episodes(45)`, `meta(102)`, `posts(77)`, `stream(35)` | `formatSeasonLinks`, `urls:moviezwap` |
| `mxplayer` | MX Player | 1.4 | india | — | `catalog(22)`, `episodes(93)`, `meta(48)`, `page(91)`, `posts(125)`, `stream(107)` | Page parser helper (`page.ts`) |
| `netflixMirror` | NetflixMirror | 2.17 | global | settings | `catalog(21)`, `episodes(17)`, `meta(17)`, `posts(49)`, `settings(29)`, `stream(26)` | Thin wrapper over `netMirrorCommon.ts` (`ott=""`) |
| `piratexplay` | PirateXPlay | 1.0 | anime | hdr | `catalog(26)`, `episodes(60)`, `meta(125)`, `posts(131)`, `stream(669)` | Standalone anime scraper |
| `primeMirror` | PrimeMirror | 2.16 | global | settings | `catalog(21)`, `episodes(17)`, `meta(17)`, `posts(49)`, `settings(29)`, `stream(26)` | Thin wrapper over `netMirrorCommon.ts` (`ott="pv"`) |
| `rareanimes` | Rareanimes | 1.2 | india | hdr | `catalog(10)`, `cinemeta(7)`, `episodes(129)`, `meta(415)`, `posts(242)`, `stream(246)` | `hubcloud`, `cinemeta.ts` re-export, `urls:RareAnimes` |
| `showbox` | ShowBox | 1.9 | english | settings | `catalog(17)`, `episodes(49)`, `meta(73)`, `posts(99)`, `settings(19)`, `stream(98)` | `urls:showbox` |
| `topmovies` | TopMovies | 1.20 | india | settings | `catalog(86)`, `episodes(97)`, `meta(123)`, `posts(93)`, `settings(19)`, `stream(610)` | `gdflix`, `hubcloud`, Cinemeta, IntroDB, `urls:Topmovies` |
| `torrentio` | Torrentio | 1.22 | global | settings | `catalog(2)`, `meta(148)`, `posts(2)`, `settings(83)`, `stream(338)` | Re-exports `../autoEmbed/catalog` & `../autoEmbed/posts`; parses language flags/codes, Cinemeta, IntroDB |
| `uhd` | UHDMovies | 2.4 | global | — | `catalog(38)`, `meta(183)`, `posts(107)`, `stream(454)` | `gdflix`, `hubcloud`, `formatSeasonLinks`, `urls:UhdMovies` |
| `cinewave` | VMovies | 2.54 | global | settings | `catalog(102)`, `cinemeta(7)`, `episodes(114)`, `meta(363)`, `posts(178)`, `settings(43)`, `stream(326)` | `hubcloud`, `cinewavedrive`, Cinemeta, IntroDB, `urls:CineWave`; also supplies `episodes`/`stream` to `gokuHD` |
| `youtube` | YouTube | 1.4 | global | settings | `catalog(21)`, `meta(227)`, `posts(147)`, `settings(25)`, `stream(288)` | Standalone YouTube scraper (trending/music/gaming/etc.) with download mode support |
| `zeefliz` | Zeefliz | 1.42 | global | settings | `catalog(10)`, `episodes(104)`, `meta(242)`, `posts(140)`, `request(68)`, `settings(43)`, `stream(151)` | `gdflix`, `hubcloud`, `zcloud`, WAF-aware `request.ts`, Cinemeta, IntroDB, `urls:zeefliz` |

### B. Main Manifest — Disabled Providers (29)

| ID | Display Name | Ver | Type | Flags | Files (line counts) | Extractors / Notes |
| --- | --- | --- | --- | --- | --- | --- |
| `Joya9tv` | Joya9tv | 1.20 | india | settings | `catalog(11)`, `episodes(76)`, `meta(160)`, `posts(156)`, `settings(35)`, `stream(204)` | `gdflix`, `hubcloud`, `urls:joya9tv` |
| `a111477` | A.111477 | 1.8 | english | — | `catalog(21)`, `episodes(70)`, `meta(102)`, `posts(42)`, `stream(39)` | `formatSeasonLinks` |
| `animetsu` | Animetsu | 1.11 | english | — | `catalog(21)`, `meta(151)`, `posts(136)`, `stream(186)` | Anime scraper |
| `cinefreak` | CineFreak | 1.100 | global | settings | `catalog(20)`, `meta(357)`, `posts(108)`, `settings(41)`, `stream(309)` | `hubcloud`, `zcloud`, Cinemeta, IntroDB |
| `cinemaLuxe` | CinemaLuxe | 1.21 | global | settings | `catalog(21)`, `episodes(80)`, `meta(102)`, `posts(84)`, `settings(35)`, `stream(101)` | `gdflix`, `hubcloud`, `urls:cinemaLuxe` |
| `dooflix` | Dooflix | 1.5 | india | — | `catalog(13)`, `meta(84)`, `posts(175)`, `stream(46)` | `urls:dooflix` |
| `durbinLive` | DurbinLive | 1.4 | global | hdr | `api(59)`, `catalog(8)`, `meta(27)`, `posts(36)`, `stream(123)` | Live TV site client (`api.ts`), fallback to `https://durbinlive.live` |
| `everything` | Everything | 1.7 | global | — | `catalog(21)`, `meta(136)`, `posts(138)`, `stream(514)` | Cinemeta, IntroDB |
| `filmyfly` | FilmyFly | 1.10 | global | — | `catalog(17)`, `episodes(39)`, `meta(54)`, `posts(89)`, `stream(58)` | `gdflix`, `urls:filmyfly` |
| `flixhq` | FlixHQ | 1.1 | english | — | `catalog(17)`, `meta(63)`, `posts(71)`, `stream(60)` | `urls:consumet` |
| `guardahd` | GuardaHD | 2.0 | italy | — | `catalog(13)`, `meta(79)`, `posts(92)`, `stream(148)` | `supeVideo`, Cinemeta |
| `hiAnime` | HiAnime | 1.3 | english | — | `catalog(21)`, `meta(98)`, `posts(71)`, `stream(58)` | `urls:consumet` |
| `katMovieFix` | KatMovieFix | 1.18 | global | settings | `catalog(10)`, `episodes(52)`, `meta(137)`, `posts(147)`, `settings(35)`, `stream(68)` | `hubcloud`, `urls:katmoviefix` |
| `kmMovies` | KmMovies | 2.36 | global | settings | `catalog(5)`, `episodes(92)`, `meta(278)`, `posts(173)`, `settings(43)`, `stream(586)` | `gofile`, `hubcloud`, Cinemeta, IntroDB, `urls:kmmovies` |
| `liveTgTv` | LiveTG TV | 1.6 | global | hdr | `README(22)`, `catalog(10)`, `images(7)`, `meta(11)`, `playlist(257)`, `posts(14)`, `stream(24)` | Public JSON API + M3U fallback (`livetgtv.lovable.app`), inline ClearKey DRM, 5-min metadata cache |
| `mkvDrama` | MKVDrama | 1.74 | global | settings | `catalog(19)`, `episodes(33)`, `links(226)`, `loader(318)`, `meta(81)`, `posts(75)`, `request(117)`, `settings(35)`, `stream(114)` | `gdflix`, `gofile`, `hubcloud`, custom `loader.ts`/`links.ts`/`request.ts` |
| `movieBox` | MovieBox App | 2.6 | global | — | `catalog(13)`, `episodes(47)`, `meta(67)`, `posts(107)`, `stream(28)` | Older app-API sibling of `movieBoxWeb` |
| `moviesApi` | MoviesApi | 1.1 | english | — | `stream(100)` | Stream-only module (`urls:moviesapi`) |
| `multi` | MultiMovies | 1.5 | global | — | `catalog(20)`, `episodes(100)`, `meta(198)`, `posts(268)`, `stream(453)` | `cineverse`, `iqst`, `vidbolt`, `urls:multi` |
| `ogomovies` | Ogomovies | 1.1 | india | — | `catalog(10)`, `meta(227)`, `posts(121)`, `stream(96)` | Standalone scraper |
| `primewire` | Primewire | 1.4 | english | — | `catalog(17)`, `meta(78)`, `posts(101)`, `stream(137)` | `urls:primewire` |
| `protonMovies` | ProtonMovies | 1.7 | global | — | `catalog(21)`, `meta(113)`, `posts(109)`, `stream(203)` | `gofile`, `urls:protonMovies` |
| `ridoMovies` | RidoMovies | 1.4 | english | — | `catalog(13)`, `meta(91)`, `posts(92)`, `stream(76)` | Cinemeta, `urls:ridomovies` |
| `ringz` | Ringz | 1.2 | global | — | `catalog(17)`, `meta(81)`, `posts(202)`, `stream(18)` | Standalone scraper |
| `skyMovieHD` | SkyMovieHD | 1.18 | global | settings | `catalog(10)`, `episodes(53)`, `meta(271)`, `posts(143)`, `settings(35)`, `stream(61)` | `hubcloud`, `urls:skymovieshd` |
| `tokyoInsider` | TokyoInsider | 1.1 | english | — | `catalog(13)`, `meta(66)`, `posts(82)`, `stream(34)` | `urls:tokyoinsider` |
| `uniquestream` | AnimeStream | 1.2 | english | — | `catalog(17)`, `episodes(47)`, `meta(66)`, `posts(71)`, `stream(88)` | Standalone scraper |
| `vadapav` | VadaPav | 1.1 | global | — | `catalog(17)`, `episodes(39)`, `meta(77)`, `posts(91)`, `stream(22)` | `urls:vadapav` |
| `world4u` | World4uFree | 1.8 | global | — | `catalog(28)`, `episodes(39)`, `meta(102)`, `posts(99)`, `stream(276)` | `urls:w4u` |

### C. NSFW Manifest — Enabled Providers (`manifest-nsfw.json`, 3)

| ID | Display Name | Ver | Type | Flags | Files (line counts) | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| `missav` | MissAV | 1.4 | global | `adult: true` | `catalog(13)`, `meta(52)`, `posts(108)`, `request(228)`, `stream(108)` | Custom WAF/request helper (`request.ts`) |
| `pornhub` | Pornhub | 1.0 | global | `adult: true` | `catalog(22)`, `meta(75)`, `posts(112)`, `request(39)`, `stream(108)` | Custom request helper (`request.ts`) |
| `xhamster` | xHamster | 1.0 | global | `adult: true` | `catalog(22)`, `meta(78)`, `posts(115)`, `stream(57)` | Standalone scraper |

---

## 7. Test Suite & Harnesses (`tests/` — 38 files)

### Test Runners & Context Harness
| File | Lines | Role |
| --- | ---: | --- |
| `tests/test-providers.js` | 732 | Full end-to-end integration runner (`npm test -- [provider] [--first] [--download] [--index=N]`). Loads built `dist/` bundles, runs `catalog` → `getPosts` → `getMeta` → `getEpisodes` (if `episodesLink`) → `getStream`, validates shapes with `zod`, prints summary. |
| `tests/test-provider.js` | 513 | Interactive single-function CLI tester (`npm run test:provider -- <provider> <fn> [--rebuild]`). Supports `getPosts`, `getSearchPosts`, `getMeta`, `getEpisodes`, `getStream` with strict `zod` validation (including `Post.preview` URL/header rules). |
| `tests/provider-test-context.js` | 307 | Test-time `providerContext` mock: serves local `urls.json` when `getBaseUrl` fetches the raw GitHub URL, provides an in-memory `kvStore`, and implements `openWebView` via `playwright-core` launching local Edge/Chrome for interactive WAF challenge testing. |

### Unit & Regression Tests (`node --test`, 35 files)
| Test File | Lines | Scope |
| --- | ---: | --- |
| `provider-build-metadata.test.js` | 23 | Build metadata header stamping & manifest extraction |
| `tracking.test.cjs` | 284 | Season/episode confident parsing (`providers/tracking.ts`) |
| `season-format.test.cjs` | 30 | `formatSeasonLinks.ts` title normalization |
| `netMirror-verify.test.cjs` | 1,188 | `netMirrorCommon.ts` verification, cookies, redirects, CF challenge *(part of `npm run test:unit`)* |
| `extraflix.test.cjs` | 833 | ExtraFlix scraping & parsing *(part of `npm run test:unit`)* |
| `internetArchive.test.cjs` | 354 | Internet Archive API & streaming *(part of `npm run test:unit`)* |
| `internetArchive-links.test.cjs` | 40 | Internet Archive link formatting *(part of `npm run test:unit`)* |
| `1flex.test.cjs` | 162 | 1Flex provider logic |
| `aniDream.test.cjs` | 558 | AniDream RPC / Seroval / parsing |
| `animesub-file-size.test.cjs` | 107 | AnimeSub+ file-size parsing |
| `animesub-links.test.cjs` | 63 | AnimeSub+ link identity & formatting |
| `animesub-season.test.cjs` | 98 | AnimeSub+ season parsing |
| `castle-sandbox.test.cjs` | 76 | Castle TV sandbox compatibility |
| `dramacool-sandbox.test.cjs` | 52 | DramaCool sandbox compatibility |
| `durbinLive.test.cjs` | 130 | DurbinLive API & parsing |
| `eonmovies.test.cjs` | 131 | EonMovies parsing/streams |
| `hdhub4u-layout.test.cjs` | 56 | HdHub4u HTML layout parsing |
| `hdhub4u-quality.test.cjs` | 32 | HdHub4u quality parsing |
| `kartoons-auth.test.cjs` | 141 | Kartoons auth header logic |
| `kartoons-sandbox.test.cjs` | 125 | Kartoons sandbox compatibility |
| `kickAssAnime-search.test.cjs` | 184 | KickAssAnime search parsing |
| `liveTgTv.test.cjs` | 156 | LiveTG TV API/M3U/DRM parsing |
| `liveTv.test.cjs` | 196 | Live TV M3U/ClearKey/crypto |
| `missav-request.test.cjs` | 149 | MissAV request handling |
| `mod-waf.test.cjs` | 60 | MoviesMod WAF handling |
| `moviebox-session.test.cjs` | 83 | MovieBox Web session handling |
| `movies4u-layout.test.cjs` | 60 | Movies4U HTML layout parsing |
| `multistream-extractors.test.cjs` | 184 | `autoEmbed` extractor suite |
| `mxplayer.test.cjs` | 69 | MX Player page parsing |
| `rareanimes.test.cjs` | 95 | Rareanimes parsing |
| `cinewave-stream.test.cjs` | 144 | VMovies stream resolution |
| `cinewavedrive-regression.test.cjs` | 99 | `cinewavedrive.ts` extractor regressions |
| `zcloud-session.test.cjs` | 27 | `zcloud.ts` session handling |
| `zcloud-waf.test.cjs` | 60 | `zcloud.ts` WAF handling |
| `zeefliz-waf.test.cjs` | 49 | Zeefliz WAF handling |

---

## 8. Knowledge Graph Findings (`graphify-out/`)

- **Size:** 2,883 nodes · 7,313 edges · 214 communities
- **Import cycles:** None detected.
- **Top 10 God Nodes (most connected abstractions):**
  1. `ProviderContext` (332 edges)
  2. `throwProviderError()` (259 edges)
  3. `getBaseUrl()` (189 edges)
  4. `Stream` (88 edges)
  5. `Info` (77 edges)
  6. `Post` (76 edges)
  7. `EpisodeLink` (63 edges)
  8. `Link` (62 edges)
  9. `asmFunc()` (61 edges — inside `providers/1flex/makimaJs.ts`)
  10. `toValidSeason()` (58 edges)
- **Graph Health Diagnostic:** 10 dangling-endpoint edges, 15 self-loop edges, 109 collapsed same-endpoint edges (AST emits both `contains` and `calls` for nested/recursive functions in JS/TS).

### Notable Repo Observations / Minor Issues Spotted
1. **`dev-server.js` line 142:** `getBuildTime()` references `this.rootDir`, which is undefined (constructor sets `this.currentDir`).
2. **`anikoto` manifest parity:** `providers/anikoto/settings.ts` exists on disk, but `manifest.json` omits `"hasSettings": true` for `anikoto`.
3. **Unused extractors:** `providers/extractors/buzzheavier.ts` and `providers/extractors/transferit.ts` are not imported by any provider.
4. **`providers/providerContext.ts` type drift:** Exports `Aes: null` and omits `openWebView`/`kvStore` required by `ProviderContext` in `providers/types.ts`.
5. **`.gitignore`:** Neither `dist/` nor `graphify-out/` is listed in `.gitignore`.

---

## 9. Common Commands

```powershell
# Type-check all providers
npx tsc --noEmit

# Build production (minified + header-stamped) bundles into dist/
npm run build

# Build unminified bundles for local debugging
npm run build:dev

# Run local dev server + file watcher (port 3001)
npm run auto

# Run static bundle checks for one provider
node .agents/skills/create-cinewave-provider/scripts/check-provider.cjs <providerId>

# Run fixed unit test subset (rebuilds first)
npm run test:unit

# Run any individual unit test
node --test tests/<file>.test.cjs

# Run interactive single-function tester
npm run test:provider -- <providerId> <getPosts|getSearchPosts|getMeta|getEpisodes|getStream> --rebuild

# Run end-to-end integration test for one provider
npm test -- <providerId> --first

# Query the persistent knowledge graph
graphify query "How does NetMirror handle Cloudflare challenges?"
```

---

## 10. Project Status, Decisions & Change History (Protocol V2 Memory)

- **Last Updated:** `2026-12-30T11:58:00+05:30`
- **Operating Protocol:** Antigravity Intelligent Development Protocol V2 active (Graphify first → Gravitas reliability → task & acceptance criteria → 3 pre-implementation reviews → minimal change → test → 3 post-implementation reviews → targeted graph refresh → update `antigravity.md`).

### Key Technical Decisions
- **Full internal rename to CineWave** (`providers/cinewave/`, `assets/cinewave.png`, `// @cinewave-provider` / `// @cinewave-version`, internal `__cinewave*` caches/DOM/kvStore keys, `.agents/skills/create-cinewave-provider/`, `cinewavedrive.ts`, renamed tests).
- **External URLs & third-party site matchers preserved** to prevent 404s and scraper breakage (`gitmcp.io/Zenda-Cross/vega-app`, `vega.8man.in`, `vega-app.in`, `vegamoviez.im`, `VegaMovies` CloudStream filter, `a:contains('Vega Drive'), a[href*='vegadrive']`, `"vegas"` server IDs). Repository raw/CDN URLs were switched to `DarkLord8750/cinewave-providers`.

### Current Project Status & Verification
- **Source & Docs:** Renamed and verified via static audit (0 unexpected internal `vega` hits), JSON parse checks (`manifest.json`, `manifest-nsfw.json`, `urls.json`, `package.json`, `.vscode/mcp.json`), and `createProviderHeader()` check (`// @cinewave-provider cinewave\n// @cinewave-version 2.54\n`).
- **Graphify (`graphify-out/`):** Current (`2,883 nodes · 7,310 edges · 197 communities`, rebuilt after rename; no rebuild needed for doc-only updates).
- **Build & Runtime Tests (`dist/`):** Working locally (`node_modules/` installed); full `npm.cmd run build` rebuilt `375` modules from `76` providers (`3662.1kb` in `52.30s`, exit 0).

### Active / Pending Tasks
- [ ] Run a full `npm.cmd run build` when ready to regenerate `dist/` for the remaining untouched providers (e.g., `dist/cinewave/` after the earlier rename), and run `npm.cmd run test:unit` (now discovers all 38 `.test.{cjs,js}` files).
- [ ] Optional remaining roadmap items: refactor `>600`-line `stream.ts` files, replace direct `fetch()` across remaining 22 older providers, add timeouts across remaining 21+ enabled providers, write unit tests for remaining untested enabled providers, and add a PR CI workflow (`tsc` + `check-provider.cjs` + `#EXTM3U` probe).

### Change History
| Date | Task | Summary | Verification | Status |
| --- | --- | --- | --- | --- |
| 2026-12-26 | Initial Repo Map | Created `antigravity.md` and built `graphify-out/` knowledge graph (2,883 nodes, 7,313 edges, 214 communities). | Verified artifact sizes & `GRAPH_REPORT.md` | Completed |
| 2026-12-26 | CineWave Rename | Renamed 6 paths + 50 files to `CineWave`/`cinewave` (incl. headers, manifest ID, extractor, tests); preserved external URLs & third-party selectors; restored `Vega Drive` selector in `providers/cinewave/stream.ts:181`; rebuilt graph (2,883 nodes, 7,310 edges, 197 communities). | JSON checks, header check, static audit, graph rebuild; `npm run build` blocked (no `node_modules/`) | Partially Completed (`dist/` rebuild pending) |
| 2026-12-26 | Protocol V2 Adoption | Recorded Protocol V2 operating rules, status, pending tasks, key decisions, and change history in `antigravity.md`; corrected workspace path and graph edge/community counts. | Direct `edit_file` inspection (Level 1 doc update; no code changed) | Completed |
| 2026-12-26 | Add & Test `hdplay4u` Provider | Created `providers/hdplay4u/{catalog,posts,meta,stream}.ts`, registered in `manifest.json` + `urls.json`, added `tests/hdplay4u.test.cjs`. Rebuilt `dist/hdplay4u/{catalog,posts,meta,stream}.js` only. `stream.ts` delegates to `../autoEmbed/stream` (no PoW/`DisableDevtool` bypass). | `node --test tests/hdplay4u.test.cjs` (3/3 pass); `check-provider.cjs hdplay4u` (pass, 4 modules); live `dist/hdplay4u` test: catalog 11+15, posts 30, search 6, movie meta (`Leave the World Behind` `tt12747748`) → 14 streams + `#EXTM3U` HTTP 200 verified, series meta (`Cobra Kai` `tt7221388`, 7 seasons) → 14 streams; brand-new regional movie `Vrushakarma` (`tt28666886`) returned 0 streams in `autoEmbed`. | Completed |
| 2026-12-26 | Core Fixes, Helpers & Catalog Expansion | Fixed `dev-server.js:142`, `anikoto` `hasSettings: true`, `moduleVersionHeader: true` on all manifests, `.gitignore` (`graphify-out/`), `package.json` `test:unit` (all `.test.{cjs,js}`), `build-bundled.js` targeted provider filter, `providerContext.ts` stubs, `test-provider.js` Zod schemas. Added `providers/http.ts`, `providers/html.ts`, `tests/shared-helpers.test.cjs`, `tests/autoEmbed-posts.test.cjs`. Expanded catalogs/filters/posts for `autoEmbed` (+`torrentio`), `hdplay4u` (+Season 0 sorted last), and `netflixMirror`/`primeMirror`/`disneyMirror` (+`All Home Trays` in `netMirrorCommon.ts`). | Rebuilt 6 providers (32 modules, 7.53s); 6/6 `check-provider.cjs` pass; 27/27 targeted unit tests pass; live Cinemeta pagination (`skip=50` + `genre=Action`, 50/50/40 items) and `hdplay4u` `Cobra Kai` season order verified. | Completed |
| 2026-12-26 | 10-Provider Catalog & Home-Feed Upgrade | Audited all 47 enabled providers. Upgraded `mxplayer` (8 rows + 5 genres, `pageSize=30`, timeout, `signal`, rich `Post` metadata), `1cinevood` (12 rows), `4khdhub` (12 rows + 8 genres, replaced raw `fetch()` + `encodeURIComponent`), `animesalt` (5 rows + 14 genres), `animeworld` (10 rows + 12 genres), `zeefliz` (4 rows + 5 HTTP-200-verified genres; pruned 6 404 categories), `movies4u` (10 rows + 10 genres), `kissKh` (6 rows + 4 genres; fixed pagination & duplicate `&type=0` bug overriding K-Drama/Anime/Hollywood), `moviezwap` (added 2026 Telugu/Tamil rows, replaced raw `fetch()`), and `drive` (replaced both raw `fetch()` calls with `providerContext.axios` + timeout). | Rebuilt 10 providers (55 modules, 12.96s) + `zeefliz` rebuild (1.90s); 10/10 `check-provider.cjs` pass; 19/19 unit tests (`mxplayer`, `movies4u-layout`, `zeefliz-waf`) pass; live posts verified on `mxplayer` (30/30/30), `kissKh` (KDrama!=Latest & P2!=P1), `4khdhub` (18), `animesalt` (82), `animeworld` (2), `movies4u` (18), `moviezwap` (21). Note: `1cinevood` returned 403 WAF challenge on live check (no bypass). | Completed |
| 2026-12-26 | Full Build & GitHub Publish | Fixed duplicate `export const genres` in `providers/mxplayer/catalog.ts`; ran full production build (`375` modules, `76` providers, `45.30s`); created public repo `https://github.com/DarkLord8750/cinewave-providers` and pushed `935` files to `main`. | `npm.cmd run build` exit 0 (`3661.6kb`), `dist/cinewave=True dist/vega=False dist/hdplay4u=True`, `git push -u origin main` exit 0 | Completed |
| 2026-12-26 | Switch Repo URLs | Switched all 55 `Zenda-Cross/vega-providers` URLs (`manifest.json` 50, `getBaseUrl.ts`, `durbinLive/api.ts`, `liveTv/sources.ts`, `README.md`, `tests/provider-test-context.js`) to `DarkLord8750/cinewave-providers`, rebuilt `dist/`, verified live raw `urls.json` + jsDelivr icon, and pushed to `main`. | `npm.cmd run build` exit 0 (`375` modules / `3662.1kb` / `52.30s`); `git grep` 0 old URLs in source/`dist/`; `manifest.json` JSON OK; `node --test` `16/16` pass (`durbinLive`, `liveTv`, `provider-build-metadata`); `check-provider.cjs` pass (`durbinLive`, `liveTv`); live raw `urls.json` & jsDelivr `cinewave.png` HTTP 200; pushed to `origin main` | Completed |
| 2026-12-26 | Fix NetMirror Family & Upgrade Castle / MovieBoxWeb + Provider Audit | Fixed `providers/netMirrorCommon.ts` `getNetMirrorBaseUrl()` to follow `CHECK_URL` (`POST action=check`) when discovery returns a `/check.php` ISP checker page (`net11.cc` 404 → `net89.cc` live) and self-heal cached 404 origins in `netMirrorRequest()`. Upgraded `castle` (14 rows + 6 genres, `PAGE_LIMIT=60`, `type`/`tag`) and `movieBoxWeb` (14 rows + 5 genres, replaced raw `fetch()` with `providerContext.axios` + timeout, SSR HTML fallback on HTTP 429). Live-audited 25 remaining enabled providers (21/25 return live posts; `kartoons` needs login, `mod`/`uhd` hit CF 403 WebView gate, `showbox` HTTP 403). | Built 5 providers (29 modules, `5.61s`); 5/5 `check-provider.cjs` pass; 22/22 unit tests (`netMirror-verify`, `castle-sandbox`) pass; live verified `getNetMirrorBaseUrl`→`https://net89.cc`, NF/PV/HS search 20/20/20 (home trays still need `t_hash_t` in app), `castle` 60/60/30/53/60/60, `movieBoxWeb` 139/304/36/9/16/11. | Completed |
| 2026-12-26 | Catalog Fixes & Repo-Wide Speedups | Ran full 44-provider catalog sweep (143/163 OK). Fixed `mxplayer` (`filterId=` wrapping + 10-min cached `userId`), `internetArchive` (`collection:Film_Noir` casing), `animesalt` (replaced empty `latest-episodes` with `popular`/`top-rated`/`ongoing`/`seasonal`/`completed`). Sped up all providers: `getBaseUrl.ts` (`4.5s` timeout, jsDelivr CDN fallback, stale-while-revalidate), `castle/castleCore.ts` (2-min `apiHome` cache + dedup), `netMirrorCommon.ts` (60s failed-unlock cooldown short-circuit + skip duplicate `hs` fetch), and replaced raw `fetch()` + removed per-post `console.log` spam in `cinewave`, `hdhub4u`, `luxMovies`. | Full build exit 0 (`375` modules / `3752.6kb` / `35.30s`) + mirror rebuild (`18` modules / `4.33s`); 10/10 `check-provider.cjs` pass; 62/62 unit tests pass (`18/18` `netMirror-verify` after cooldown tweak); live verified: `mxplayer` Malayalam/Drama 0→30, `internetArchive` Film Noir 0→24, `animesalt` Popular/Top Rated 153/153, `castle` cached 1ms (from 591ms), NF/PV/HS 2nd+ rows 297–515ms (from 3.8–7.0s), `cinewave`/`hdhub4u`/`luxMovies` 196–250ms. | Completed |
| 2026-12-26 | Full Optimization & Reliability Upgrade | Added `pure_funcs: ["console.log"]` in `build-bundled.js` (keeping `console.warn`/`error` & `build:dev` logs; saved 32.8 KB across `dist/`), added `.github/workflows/ci.yml` (build + `check-provider.cjs` excl. stream-only `moviesApi` + `test:unit`), added `12s` timeouts across all 18 remaining enabled `posts.ts` files (`extraflix` & `kickAssAnime` inline constant for custom test loaders; added `signal` in `katmovies`, `uhd`, `youtube`), replaced raw `fetch()` in `movieBoxWeb/{meta,stream}.ts`, bounded `aniskip.ts` `enrichAnimeEpisodesWithSkipTimings` concurrency to `6`, added `Recently Added K-Show` to `dramacool`, and added `Clear Cache & Reset Session` (`type: "button"` + `onSettingsAction`) to `netflixMirror`/`primeMirror`/`disneyMirror`. Kept `buzzheavier.ts` & `transferit.ts` (actively used by `cinewavedrive.ts`). | Full build exit 0 (`375` modules / `3719.8kb` / `41.64s`); `extraflix`+`kickAssAnime` rebuild (`8` modules / `1.56s`); `check-provider.cjs` `75/76` pass (only disabled stream-only `moviesApi` lacks `catalog.ts`); unit tests: `222/240` initial + `25/25` `extraflix`/`kickAssAnime` after inline timeout fix → **`231/240`** passing (9 pre-existing untouched failures: `moviebox-session` ×7, `aniDream` ×1, `tracking` ×1); live checks passed (`dramacool` K-Show 34, `movieBoxWeb` `getMeta`, NetMirror `clearCache` preserves manual `t_hash_t`, 15-provider smoke test). | Completed |
| 2026-12-26 | NSFW Provider Timeouts & Verification | Added `DEFAULT_REQUEST_TIMEOUT_MS` (`12s`) across `missav/request.ts`, `pornhub/request.ts` (inherited by `posts`/`meta`/`stream`), and `xhamster/{posts,meta,stream}.ts`. Already have `signal`, `aspectRatio`, `preview`, and `throwProviderError`. | Rebuilt 3 NSFW providers (`12` modules / `63.9kb` / `0.97s`); `check-provider.cjs` `3/3` pass; `tests/missav-request.test.cjs` `3/3` pass; live `xhamster` `Trending` 9 items + `getMeta` OK (`missav` CF WebView gate, `pornhub` `ECONNRESET` externally). | Completed |
| 2026-12-26 | NSFW Catalog Expansion & xHamster JSON Parser | Expanded `xhamster` (8 rows + 21 HTTP-200 genres; skipped 404 `/best/yearly` & `/categories/ebony`) and added recursive `window.initials` `videoThumbProps` parsing in `xhamster/posts.ts` (jumping 7–9 items → 46–50 items per page!). Expanded `missav` (+10 `search:`-routed genres in `catalog.ts` & `posts.ts`) and `pornhub` (5 → 11 sort/filter rows). | Rebuilt 3 NSFW providers (`12` modules / `66.7kb` / `1.14s`) + `xhamster` (`4` modules / `0.51s`); `check-provider.cjs` `3/3` pass; `missav-request.test.cjs` `3/3` pass; live `xhamster`: `""` 50, `/best/daily` 46, `/4k` 50, `/vr` 46, `/categories/indian` 46, `/categories/amateur` 46. | Completed |
| 2026-12-26 | Castle Preview/Subs, NetMirror Titles & Seekbar Check | Diagnosed Castle short newly-released movies: Castle's server itself returns `memberLevel: 1`, `unlockPlayback: false`, `isPreview: true` (`index_preview_*.m3u8`); did NOT bypass membership lock. Tagged locked posts `cornerTag: "Preview"`, updated `castle/stream.ts` to label `isPreview: true` streams `Preview Only` (`tag`/`tags: ["Preview"]`) and attach `v.subtitles`. Fixed NetMirror `Item <id>` titles in `netMirrorCommon.ts` (`extractTrayCardTitle` on trays + `#top10` which previously hardcoded `alt: ""`; bounded concurrency `6` + 1 retry + `data.title`/`t` parsing + cache writeback). Confirmed seekbar thumbnails are **not supported** by `Stream` in `providers/types.ts` (must be added in CineWave App first). | Rebuilt 4 providers (`23` modules / `530.9kb` / `5.48s`); `check-provider.cjs` `4/4` pass; `22/22` unit tests (`netMirror-verify`, `castle-sandbox`) pass; live Castle `King`: `cornerTag: "Preview"`, streams labeled `Preview Only` with `subs: 1`. | Completed |
| 2026-12-26 | Fix 9 Pre-Existing Unit Tests (CI 240/240 Green) | Updated stale mocks in `tests/moviebox-session.test.cjs` (stubbed `./playCrypto` + `parseNuxtDetail` and scoped `Cookie: "token="` check to `/subject/play?`), `tests/aniDream.test.cjs` & `tests/tracking.test.cjs` (updated `EPISODES_SLICE` hash `33c4f1e3` → `64137805` and wrapped response in `{ rows, total }`). Zero production code changed. | Full 38-file suite: **`240/240` passed, `0` failed** (`21.9s`, exit 0). | Completed |
| 2026-12-26 | NetMirror Top 10 Title Seeding & Refresh | Seeded `titleCache` from all sibling home trays inside `getCachedHomeTrays()` so `#top10` cards inherit real titles at zero request cost; added single `Invalid User` session refresh (`refreshNetMirrorSessionCookie`) + `name`/`data.name` fallback in `netMirrorGetPosts()`; added regression test in `tests/netMirror-verify.test.cjs`. | Rebuilt 3 mirrors (`18` modules / `468.7kb` / `4.63s`); `check-provider.cjs` `3/3` pass; `tests/netMirror-verify.test.cjs` **`19/19` pass**; pushed with test fixes to `origin main`. | Completed |
| 2026-12-27 | Add `eporner` NSFW Provider | Created `providers/eporner/{catalog,posts,meta,stream}.ts` (API v2 search/meta with HTML meta fallback, `yt-dlp`-matching 4×8-hex→base36 `calcHash` + `/xhr/video/<vid>` stream resolution, H.264-over-AV1 & `isDownload` MP4-first sorting, Cloudflare detection without bypass, `12s` timeouts & `signal`), registered in `manifest-nsfw.json` (`adult: true`, `moduleVersionHeader: true`), added `tests/eporner.test.cjs`, and built `dist/eporner/`. | `tsc --noEmit`: 0 errors in `providers/eporner/` (pre-existing errors elsewhere); `node build-bundled.js eporner`: 4 modules (`27.4kb` / `2.29s`); `node --test tests/provider-build-metadata.test.js tests/eporner.test.cjs`: **`7/7` pass**; `check-provider.cjs eporner`: pass. Live `eporner.com` probe timed out (`ECONNABORTED`, 12s) from this network (fixture-verified only). | Completed (fixture-verified) |
| 2026-12-27 | Eporner Seekbar Thumbnails & XHR Params | Added optional backward-compatible `StreamThumbnails` (`type: "vtt" \| "sprite"`, `url`, optional `spriteUrl`, `headers`) to `providers/types.ts`. Updated `providers/eporner/stream.ts` to extract `tiles.vtt` (`/vtt/<videoFID>/tiles.vtt`) + `tiles.jpg` sprite URL from page HTML (prioritizing `videoFID` over sidebar thumbs; never polluting `subtitles`), and aligned `/xhr/video/<vid>` query params (`pixelRatio=1`, `playerWidth=0`, `playerHeight=0`, `embed=false`, `supportedFormats=hls,mp4`). Expanded `tests/eporner.test.cjs`. | `node build-bundled.js eporner`: 4 modules (`29.0kb` / `0.49s`); `tests/provider-build-metadata.test.js` + `tests/eporner.test.cjs`: **`7/7` pass**; `check-provider.cjs eporner`: pass. CineWave App player must read `stream.thumbnails` to render previews. | Completed (fixture-verified) |
| 2026-12-27 | Sync Upstream `Zenda-Cross/vega-providers` (Dec 21–27) | Audited all 22 upstream commits since `2026-12-21` (repo already matched through `2a789ab`, Dec 24) and ported all **9 missing commits** (`c337b44`–`55625a2`) preserving CineWave renames, `DarkLord8750/cinewave-providers` icon URLs, `Stream.thumbnails`, and local enhancements: added `providers/extractors/megaplay.ts` + `animesalt` v1.5 + `flixcloud` Turnstile error + `aniDream` v1.8 HLS download fallback; `aniskip.ts` 60-ep bulk cap + `animesub` v2.1 + `kartoons2` v1.03 catalog search fallback + `katmovies` v1.42/v1.43 filter + `moviezwap` v1.5 URL/type fix + `topmovies` v1.21/v1.22 AJAX search; `tests/test-providers.js` `getSearchPosts` step; disabled `eonMovies` + `DEFAULT_NETMIRROR_BASE_URL`→`net90.cc`; `netMirrorCommon.ts` distinct tray fallback (`netflixMirror` v2.18, `primeMirror` v2.17, `disneyMirror` v2.9, preserving `"all"` tray & title seeding); re-enabled `kmMovies` v2.38 (`kmmovies.homes`, `epx-btn`, `Transferit`, `tracking`); `hubcloud.ts`/`zcloud.ts` TBOX skip & GDrive redirect validation + `tests/hubcloud-gdrive.test.cjs`; `providers/types.ts` `downloadOptions` + `docs/download-options.md` + `AGENTS.md`; `kickAssAnime` v1.8 `downloadOptions`. Also fixed `animesub/meta.ts` (`shouldEnrichBulkSkip` scope in `getCinemetaInfo`) and `netMirror-verify.test.cjs` (`net90.cc`). | `node build-bundled.js`: **379 modules / 77 providers** (`3846.3kb`, `50.11s`) + `animesub` rebuild (`1.82s`); `check-provider.cjs`: **26/26 pass**; full 40-file suite: **`252/252` pass** (`250/252` initial → `43/43` re-run after 2 fixes). | Completed (pushed `6c53017`) |
| 2026-12-28 | Fix NetMirror Search Routing & Tray Parsing | Diagnosed why only `All Home Trays` showed data on NetMirror: `selectTrayForFilter()` intercepted every non-`all` row & genre whenever `trays.length > 0`, making `search.php` unreachable (and NetMirror has no `/mobile/movies` or `/mobile/series` JSON API — verified via `net90.cc` probe, `yuzono/anime-extensions` `NetMirror.kt`, and `netmirrorM/plugin.js`). Refactored `netMirrorGetPosts()` in `providers/netMirrorCommon.ts` to: keep `All Home Trays` (`filter: "all"`) & exact/alias home tray matches fast (0 extra requests), query prefix-aware `/mobile/<prefix>search.php?s=<term>` for genres & unmatched filters (with `normalizeSearchTermForFilter()` mapping e.g. `Sci-Fi & Fantasy`→`sci-fi`, `Action Films`→`action`), and fall back to `selectTrayForFilter()` only when `search.php` returns empty/error. Hardened `parseHtmlTrays()` for `.lolomoRow`, `h3`/`.tray-title`/`.row-header-title`/`.tray-link`, and direct `a[data-post]` cards. Bumped `netflixMirror` v2.19, `primeMirror` v2.18, `disneyMirror` v2.10. | `node build-bundled.js netflixMirror primeMirror disneyMirror`: 18 modules (`480.6kb` / `7.56s`); `check-provider.cjs`: **`3/3` pass**; `tests/netMirror-verify.test.cjs`: **`21/21` pass**. Note: live Chrome browser inspection failed (`DevToolsActivePort` missing) and `net90.cc` requires `t_hash_t` verification cookie for live authenticated tray checks. | Completed (pushed `a8afee4`) |
| 2026-12-28 | Sync Upstream `Zenda-Cross/vega-providers` (`a57696d`, `698f550`) | Ported `urls.json` `RareAnimes` → `https://www.rareanimes.click` (`a57696d`) and added shared `providers/hlsDownloadOptions.ts` + `tests/hls-download-options.test.cjs` (`698f550`), wiring HLS `downloadOptions` into `1flex` (`v1.1.4`), `aniDream` (`v1.9`), `anikoto` (`v2.5`), `animesalt` (`v1.6`), `animeworld` (`v1.2`), `autoEmbed` (`v3.14` + rebuilt `hdplay4u`), `kickAssAnime` (`v1.9`), `kissKh` (`v1.7`), `mxplayer` (`v1.5`), `piratexplay` (`v1.1`), `youtube` (`v1.5`), and `netMirrorCommon.ts` (preloaded playlists, bumped `netflixMirror`→`v2.20`, `primeMirror`→`v2.19`, `disneyMirror`→`v2.11`). Preserved CineWave renames, `DarkLord8750/cinewave-providers` icon URLs, and NetMirror `search.php` routing fix. | `node build-bundled.js` (15 providers): **77 modules** (`1325.7kb`, `27.82s`); `check-provider.cjs`: **15/15 pass**; `node --test` (8 affected suites incl. `hls-download-options`, `netMirror-verify`, `aniDream`, `1flex`, `kickAssAnime-search`, `mxplayer`, `hdplay4u`, `autoEmbed-posts`): **`53/53` pass**. | Completed (pushed `2959ad5`) |
| 2026-12-28 | Add `NetmirrorV2` (`netmirrorV2`, trimmed from `cloudstream/`) | Removed the other 5 CloudStream ports (`eclipsia`, `eclipsiaAnime`, `eclipsiaBdix`, `eclipsiaArchive`, `liveSports`), `providers/eclipsiaScrapers/`, 4 unused icons, and `tests/cloudstream-ports.test.cjs`. Kept only NetMirror (`soryn` NewTV `otp.php` API) renamed to **`netmirrorV2`** (**`NetmirrorV2`**) with `providers/netmirrorV2/{catalog,posts,meta,stream,soryn}.ts`, `providers/eclipsiaBridge.ts`, `assets/netmirrorV2.png`, `manifest.json` (`v1.0`, `moduleVersionHeader: true`), and `tests/netmirrorV2.test.cjs`. Left `cloudstream/` untouched. | `node build-bundled.js netmirrorV2`: **4 modules** (`58.0kb`, `2.60s`); `check-provider.cjs netmirrorV2`: **pass**; `node --test tests/netmirrorV2.test.cjs`: **`3/3` pass**; `provider-build-metadata.test.js`: **`2/2` pass**; `tsc --noEmit`: **0 errors** in `netmirrorV2`/`eclipsiaBridge`; live `dist/netmirrorV2/stream.js` (`Fight Club` `550`/`tt0137523`): **2 streams** (`NetMirror • Netflix` `dlOpts: 30`, `NetMirror • Disney+ Hotstar` `dlOpts: 3`), HTTP `206` `#EXTM3U` verified (`2922` bytes). | Completed (pushed `fa481c0`) |
| 2026-12-28 | Upgrade `NetmirrorV2` (`v1.1`) to Native NewTV Catalog | Replaced the 6-row `autoEmbed` Cinemeta wrapper with NetMirror's native NewTV API (`https://tv.imgcdn.kim/newtv/main.php`, `post.php`, `episodes.php`, `search.php`, `player.php`) via new `providers/netmirrorV2/newtv.ts` + `episodes.ts`. Added **16 catalog rows** across Netflix (`all`/`movie`/`show`, 27 trays each), Prime Video (`all` 28 / `movie` 18 / `show` 18 trays, landscape `pv/341/` posters since `poster/v/` 404s), and Disney+ Hotstar (`all` 15 trays) + **16 multi-OTT genres**, with `nmv2|` direct playback & token-refresh retry (keeping `runSoryn` fallback for legacy TMDB payloads). Fixed `meta.ts` to match `Info` (`poster`, `image`, `tags`, `cast`, `morelike_poster`), ignored `post.php` `t` tracking URL, used `search.php` `imgcdn`, and raised `episodes.ts` cap `12→40`. Hardened `stream.ts` after checking `cloudstream/soryn/` and reproducing Media3 `22004 (404)` & `23002 (non-#EXTM3U)`: forced fresh `otp.php` token retry when `player.php` returns `status === "otp"` or invalid `in=` (`in=unknown`), normalized `Referer` (`https://net90.cc/`) + `Origin` (`https://net90.cc`), validated master (`#EXT-X-STREAM-INF`, rejecting empty manifests, `220884`, `in=unknown`, `https:///files/`) and first variant playlist (rejecting `404` / `Only Valid Users Allowed. error: in` / `File Has been Removed.`), and reused `preloaded` playlists in `attachHlsDownloadOptions`. Note: NewTV CDNs (`tv.imgcdn.kim`, `s22`, `s35`, `s88`) are dual-stack Cloudflare and bind sub-playlist `in=<IP>::...` tokens to the requester IP. | `node build-bundled.js netmirrorV2`: **5 modules** (`88.2kb`); `check-provider.cjs netmirrorV2`: **pass** (`v1.1`); `node --test tests/netmirrorV2.test.cjs`: **`7/7` pass**; `tsc --noEmit`: **0 errors** in `netmirrorV2`; live smoke: `search Panchayat` **5**, `meta Lucifer` (cast **16**, **6** seasons), `HS Inside Out 2` → **1** stream (`dlOpts: 6`), `Fight Club` → **2**, dead `HS 1260014884` → **0**. | Completed (pushed `c342e28`) |
| 2026-12-29 | Fix `NetmirrorV2` (`v1.2`) Empty Links Regression | In `v1.1`, blocking master + variant probes inside `getStream()` silently dropped all links whenever the probe timed out, returned non-200, or hit a sandbox/network error on mobile. Changed `providers/netmirrorV2/stream.ts` to best-effort master checking only (only drops HTTP 200 confirmed fake/empty manifests: `220884`, `in=unknown`, `https:///files/`, empty `#EXTM3U`), removed the blocking variant probe, dropped the forced `Chrome/159` `User-Agent` (sending only `Referer: https://net90.cc/` + `Origin: https://net90.cc` to match `cloudstream/soryn` & `netMirrorCommon.ts`), replaced `new URL(...)` in `extractOrigin` with regex, and added `parseJsonObject()` in `providers/netmirrorV2/newtv.ts` for stringified JSON responses. Bumped `manifest.json` to `1.2`. | `node build-bundled.js netmirrorV2`: **5 modules** (`88.2kb`); `check-provider.cjs netmirrorV2`: **pass** (`v1.2`); `node --test tests/netmirrorV2.test.cjs`: **`7/7` pass**; `tsc --noEmit`: **0 errors** in `netmirrorV2`; live smoke: `Fight Club` → **2** (`NF` `dlOpts: 30`, `HS` `dlOpts: 3`), `PV Maharani` → **1**, `HS Inside Out 2` → **1**, dead `HS 1260014884` → **0**. | Completed (pushed `f173e45`) |
| 2026-12-29 | Fix `NetmirrorV2` (`v1.3`) Episode/Movie Images & Direct Muxed Streams | Verified `Drishyam: The Conclusion` (`83074116`) & `Dhurandhar The Revenge (Uncensored)` (`82813021`) live: master (`tv.imgcdn.kim`) serves `200` without `Referer`, child playlists (`freecdn210.top`, `s88.nm-cdn30.top`) return **`404`** when `Referer` is missing/stripped across hosts, and `.woff`/`.woff2` MPEG-TS segments return **`206` even without `Referer`**. Added `extractMuxedVariants()` (for muxed-audio titles like `Drishyam`, puts direct single-hop `1080p`/`720p`/`480p` CDN playlists first while keeping multi-audio masters intact for titles like `Dhurandhar`) and `extractMasterSubtitles()` (direct `subscdn.top` `.vtt` with `[`/`]` encoded). Restored episode images (`getEpisodeImageUrl`: `nf` `/epimg/150/`, `pv` `/pvepimg/341/`, `hs` `/hsepimg/`, all verified HTTP `200`) in `episodes.ts` and `meta.ts` static `directLinks`, and switched Netflix `poster` in `meta.ts` & `posts.ts` search from `/poster/341/` (`image/jpg`) to `/poster/v/` (`image/jpeg`). Bumped `manifest.json` to `1.3`. | `node build-bundled.js netmirrorV2`: **5 modules** (`91.8kb`); `check-provider.cjs netmirrorV2`: **pass** (`v1.3`); `node --test tests/netmirrorV2.test.cjs`: **`8/8` pass**; `tsc --noEmit`: **0 errors** in `netmirrorV2`; live smoke: `Drishyam` → **4** streams (`1080p`/`720p`/`480p` direct on `freecdn210.top` + `auto`, **8** `.vtt` subs) + `poster/v/` & `poster/h/`; `Dhurandhar 82813021` → **1** multi-audio master + **1** `.vtt` sub; `Lucifer ep0` → `epimg/150/80138256.jpg`. | Completed (pushed `bb88793`) |
| 2026-12-29 | Harden `NetmirrorV2` (`v1.4`) from `netMirrorCommon` & `cloudstream` | Added on-demand `checknewtv.php` NewTV API base discovery (`getNewTvApiBase()` across the 4 live domains: `mobiledetects.com`, `mobiledetect.app`, `mobidetect.art`, `mobidetect.cc`; cached 6h in `kvStore`, zero cold-start penalty — only triggered on network failure) adapted from `netMirrorCommon.ts:1220`. Added UTF-8 BOM stripping & CRLF→LF normalization (`sanitizePlaylistText()`) plus header control-char sanitization adapted from `cloudstream`'s `PlaylistSanitizer.kt` & `HeaderRules`. Bumped `manifest.json` to `1.4`. | `node build-bundled.js netmirrorV2`: **5 modules** (`101.6kb`); `check-provider.cjs netmirrorV2`: **pass** (`v1.4`); `node --test tests/netmirrorV2.test.cjs`: **`9/9` pass**; `tsc --noEmit`: **0 errors** in `netmirrorV2`; live smoke: `Drishyam` **4** streams (**8** `.vtt` subs), `Dhurandhar` **1** multi-audio master (**1** `.vtt` sub). | Completed (pushed `a471b8c`) |
| 2026-12-29 | Port All 87 `CXXX-master` NSFW Providers | Built shared sandbox-safe [cxxxCommon.ts](file:///d:/Downloads/vega-providers-main/providers/cxxxCommon.ts) (HTTP/timeout/signal/CF detection, pure-JS `p,a,c,k,e,d` unpacker, media/subtitle extraction, dedupe) and [cxxxEmbeds.ts](file:///d:/Downloads/vega-providers-main/providers/extractors/cxxxEmbeds.ts) (`dood`, `streamtape`, `mixdrop`, generic packed/media embeds). Ported all **87** active Kotlin plugins from `CXXX-master/` (excl. `.github`, `gradle`, `OldExtensions`) in 6 parallel batches, renaming the 4 overlapping NSFW entries to **`missavV2`**, **`epornerV2`**, **`xhamsterV2`**, and **`pornhubV2`** (leaving original `missav`, `eporner`, `xhamster`, `pornhub` untouched). Added all 87 entries to `manifest-nsfw.json` (`adult: true`, `moduleVersionHeader: true`, `v1.0`; total `91` NSFW providers). Added [tests/cxxx-nsfw.test.cjs](file:///d:/Downloads/vega-providers-main/tests/cxxx-nsfw.test.cjs). Left `CXXX-master/` untouched. | `node build-bundled.js` (87 IDs): **348/348 modules** (`2814.3kb`, `20.84s`); `check-provider.cjs`: **`87/87` pass**; `node --test tests/cxxx-nsfw.test.cjs`: **`6/6` pass**; `tsc --noEmit`: **0 errors** in `cxxxCommon`/`cxxxEmbeds`/all 87 providers; live 12-provider sample: **5** returned posts (`xnxx` 47, `xvideos` 48, `hstream` 25, `chaturbate` 128, `javtiful` 23), **2** surfaced CF cleanly (`pornone`, `hentaihaven`), **5** hit ISP reset/DNS block (`epornerV2`, `pornhubV2`, `porntrex`, `hanime`, `cam4`). | Completed (pushed `becf8ad`) |
| 2026-12-29 | Add `MovieBox V2` (`movieBoxV2`) | Ported decompiled `MovieBoxProvider` v58 from `cloudstream/New folder/` into `providers/movieBoxV2/{crypto,api,catalog,posts,meta,stream}.ts` (no `DonationManager`/ad logic). Implemented pure-JS MD5, HMAC-MD5, Base64, `x-client-token`, `x-tr-signature`, and `x-client-build` signing (verified byte-for-byte against Node `crypto`). Supports guest token auth (`apig.inmoviebox.com`), **30 catalog rows + 7 genres** (`tab/ranking-list` + `subject-api/list`), `search/v2`, `subject-api/get` + `season-info`, multi-dub `play-info` with `signCookie` + captions, and `h5-api.aoneroom.com` web fallback + `hlsDownloadOptions`. Registered in `manifest.json` (`v1.0`, `type: "india"`, `moduleVersionHeader: true`; `movieBox` and `movieBoxWeb` untouched). Added [tests/movieBoxV2.test.cjs](file:///d:/Downloads/vega-providers-main/tests/movieBoxV2.test.cjs). | `node build-bundled.js movieBoxV2`: **4 modules** (`66.3kb`); `check-provider.cjs movieBoxV2`: **pass** (`v1.0`); `node --test tests/movieBoxV2.test.cjs`: **`3/3` pass**; `tsc --noEmit`: **0 errors** in `movieBoxV2`; live E2E: `Trending` **14**, `Indian Movies` **15**, `Search Breaking Bad` **14**, movie `Irandu Vaanam` → HTTP **`206` (`1024` bytes, `video/mp4`)**, series `Breaking Bad` (**5** seasons, S1 **7** eps) → **`1080p mp4`**. | Completed (local, not yet pushed) |
| 2026-12-29 | Add `MovieBox IN V2` (`movieBoxINV2`) | Ported `MovieBoxProviderIN` v60 regional homepage flow from `cloudstream/New folder (2)/` into `providers/movieBoxINV2/{catalog,posts,meta,stream}.ts`, reusing `../movieBoxV2/api`, `../movieBoxV2/meta`, and `../movieBoxV2/stream` directly (zero crypto/meta/stream duplication, no `DonationManager`/ad logic). Supports **`/wefeed-mobile-bff/tab-operating`** (`BANNER`, `SUBJECTS_MOVIE`, `CUSTOM`, `APPOINTMENT_LIST`) with 5-minute per-`tabId` caching, automatic `tab/ranking-list` pagination on `page > 1` via `deepLink`/`fallbackCategoryType`, merged `tab|0` & `tab|2` views, **25 India catalog rows + 15 genres** (fixed `Tamil dub` / `Telugu dub` `classify` values and replaced 3 client-gated `tabId=2` rows with 2 verified permanent rows), and `search/v2`. Registered in `manifest.json` (`v1.0`, `type: "india"`, `moduleVersionHeader: true`). Added [tests/movieBoxINV2.test.cjs](file:///d:/Downloads/vega-providers-main/tests/movieBoxINV2.test.cjs). | `node build-bundled.js movieBoxINV2`: **4 modules** (`69.8kb`); `check-provider.cjs movieBoxINV2`: **pass** (`v1.0`); `node --test tests/movieBoxINV2.test.cjs`: **`3/3` pass**; `tsc --noEmit`: **0 errors** in `movieBoxINV2`; full live audit: **`25/25` catalog rows non-empty**, **`15/15` genre rows non-empty**, `Bollywood P2` **15**, `Search Pushpa` **18**, `The Vvaan` → `1` stream → HTTP **`206` (`1024` bytes, `video/mp4`)**. | Completed (local, not yet pushed) |
| 2026-12-29 | Add 5 `cloudstream/New folder/` Providers (`v1`/`v2`/`v3`) | Inspected all 5 `classes.dex` archives in `cloudstream/New folder/` (note: jadx `.java` output had overlapping `DonationConfig` dumps, so endpoints were verified straight from DEX). Added **`castleV2`** (`Castle TV V2`, re-exports `../castle/*` — same `api.hlowb.com` + AES-128-CBC API), **`cncverseV2`** (`CNCVerse V2`, re-exports `../netmirrorV2/*` — same NewTV API), **`cncverseV3`** (`CNCVerse V3`, unified NF/PV/HS Mobile API wrapper over `../netMirrorCommon`), **`sonylivV1`** (`SonyLIV V1`, `apiv2.sonyliv.com` token + 26 trays across `PAGE/35223`, `7738`, `7745` + 8 genres + `DETAIL`/`BUNDLE` + dynamic `episodes.ts` + `sxcce.dpdns.org/sl/` ClearKey/Widevine stream parser omitting DRM when `isDownload=true` + tray/JioTV search), and **`pikashowV1`** (`Pikashow V1`, `manoda.co`/`samui390dod.com` `/v1/api/videos` & `/v1/api/video` + `headerStr` headers). Fixed `cncverseV3/episodes.ts` (`url` → `seasonId`) caught by `tsc`. Registered all 5 in `manifest.json` (`v1.0`, `moduleVersionHeader: true`). Added [tests/cloudstream-new-folder.test.cjs](file:///d:/Downloads/vega-providers-main/tests/cloudstream-new-folder.test.cjs). | `node build-bundled.js` (5 IDs): **24/24 modules** (`380.9kb`); `check-provider.cjs`: **`5/5` pass**; `node --test tests/cloudstream-new-folder.test.cjs`: **`3/3` pass**; `tsc --noEmit`: **0 errors** across all 5 after `episodes.ts` fix; live E2E: `castleV2` (**60** posts, **8** search, `King` → **2** streams), `cncverseV2` (**20** posts, **10** search, `Aakasam Lo Oka Tara` → **1** stream), `cncverseV3` (**20** posts, **60** search; `meta` requires `t_hash_t` cookie), `sonylivV1` (**15** posts, **1** search, `Haiwaan` meta OK, **0** streams — `sxcce.dpdns.org/sl/` returning Cloudflare **`502`**), `pikashowV1` (**0** — `manoda.co` `ECONNRESET`, `samui390dod.com` `ENOTFOUND`). | Completed (local, not yet pushed) |
| 2026-12-29 | Remove Exact Duplicate Providers | Deleted `castleV2` (exact re-export of `castle`) and `cncverseV2` (exact re-export of `netmirrorV2`) across `providers/`, `dist/`, `manifest.json`, and [tests/cloudstream-new-folder.test.cjs](file:///d:/Downloads/vega-providers-main/tests/cloudstream-new-folder.test.cjs). Kept `castle`, `netmirrorV2`, `cncverseV3`, `pikashowV1`, and `sonylivV1`. | `manifest.json`: **79** entries (`50` enabled, `29` disabled), `0` refs to removed IDs; `check-provider.cjs`: **`5/5` pass** (`castle`, `netmirrorV2`, `cncverseV3`, `pikashowV1`, `sonylivV1`); `node --test`: **`5/5` pass** (`cloudstream-new-folder`, `provider-build-metadata`). | Completed (local, not yet pushed) |
| 2026-12-29 | Merge `movieBoxINV2` into `movieBoxV2` (`v1.1`) | Merged `movieBoxINV2`'s regional India `tab-operating` rows (`op\|`, `tab\|`, `rank\|` with 5-min `tabId` cache & `deepLink`/`fallbackCategoryType` page-2+ pagination) and regional genres (`Tamil dub`, `Telugu dub`, `Malayalam`, `Kannada`, `Bengali`, `Thriller`, `Drama`) into `providers/movieBoxV2/{catalog,posts}.ts` and folded its tests into [tests/movieBoxV2.test.cjs](file:///d:/Downloads/vega-providers-main/tests/movieBoxV2.test.cjs). Deleted `providers/movieBoxINV2/`, `dist/movieBoxINV2/`, and `tests/movieBoxINV2.test.cjs`. Bumped `movieBoxV2` to `v1.1` in `manifest.json` (`78` entries: `49` enabled, `29` disabled). | `node build-bundled.js movieBoxV2`: **4 modules** (`71.0kb`); `check-provider.cjs movieBoxV2`: **pass** (`v1.1`); `node --test tests/movieBoxV2.test.cjs`: **`4/4` pass**; `tsc --noEmit`: **0 errors**; full live audit: **`45/45` catalog rows non-empty**, **`16/16` genre rows non-empty**, `Bollywood P2` **15**, `Search Breaking Bad` **14**, `The Vvaan` → `1` stream → HTTP **`206` (`1024` bytes)**. | Completed (local, not yet pushed) |
| 2026-12-29 | Fix `cncverseV3` (`v1.1`) Dialog Loop & `movieBoxV2` (`v1.2`) H5/Placeholder Bugs | Live-diagnosed all 4 new plugins: (1) `cncverseV3`: `userver.net90.cc` returns CF `403`, causing repeated `openWebView` prompts; added `setNetMirrorWebViewEnabled(false)` in `netMirrorCommon.ts` (default `true` for existing mirrors), called it in `cncverseV3/{posts,meta,episodes,stream}.ts` (matching CloudStream's silent mode, no CF bypass), and added `cncverseV3/settings.ts` (`t_hash_t`, `baseUrlOverride`, `clearCache`, `hasSettings: true`). (2) `movieBoxV2`: fixed `wefeed-h5-bff`→`wefeed-h5api-bff` in `api.ts`/`stream.ts`, added `signHeaderKey`, and filtered MovieBox's 23s dummy clip (`80da52722ee7de7a4303290af6783424.mp4` / `dur<=30 && size<=1.5MB`) — proved ALL MovieBox mirrors (`api3.aoneroom.com`, `mzfi.me`, `netnaija.film`, `movieboxhd.net`, `123moviesfree.club`, `officialmoviebox.com`, `h5-api.aoneroom.com`) currently return that 23s dummy clip or empty `play/v2`. (3) Confirmed `sonylivV1` (`sxcce.dpdns.org/sl/` Cloudflare `502`) and `pikashowV1` (`manoda.co` `ECONNRESET`, `samui390dod.com` `ENOTFOUND`) remain blocked upstream. | `node build-bundled.js cncverseV3 movieBoxV2`: **10 modules** (`243.4kb`); `check-provider.cjs`: **`2/2` pass**; `node --test` (`movieBoxV2`, `cloudstream-new-folder`, `netMirror-verify`): **`30/30` pass**; `tsc --noEmit`: **0 errors** in `cncverseV3`/`movieBoxV2`/`netMirrorCommon`. | Completed (pushed `acec62e`) |
| 2026-12-29 | Separate NSFW Providers into `provider-nsfw/` | Moved all **91** NSFW provider directories plus `cxxxCommon.ts` and `extractors/cxxxEmbeds.ts` from `providers/` to `provider-nsfw/` (rewrote relative imports across `366` files to `../../providers/{http,providerErrors,types}` / `../providers/...`). Updated `manifest-nsfw.json` header (`"sourceDir": "provider-nsfw"`), `build-bundled.js` (scans both `providers/` and `provider-nsfw/` with duplicate guard, still outputting to `dist/<id>/`), `check-provider.cjs`, `tsconfig.json`, `nodemon.json`, and 3 test files (`cxxx-nsfw`, `eporner`, `missav-request`). | `node build-bundled.js` (91 NSFW IDs): **364/364 modules** (`2910.2kb`, `60.99s`); `check-provider.cjs`: **`91/91` pass**; `tsc --noEmit`: **0 errors** in `provider-nsfw/`; `tests/cxxx-nsfw.test.cjs` **`6/6` pass** (`16/16` total NSFW/metadata tests pass). | Completed (pushed `ab84ec2`) |
| 2026-12-30 | Full 49-Provider Live Audit & Fix `zeefliz` (`v1.44`), `gokuHD` (`v1.10`), `movieBoxWeb` (`v2.18`) | Audited all 49 enabled providers in `manifest.json` (`28/49` passing initially after fixing callable-`axios` test harness). Fixed 3 real bugs: (1) **`zeefliz`** (`providers/zeefliz/stream.ts`): matched `vega-city` / `/box/` / `HubCloud`/`ZCloud4K` links and added `extractZCloud4KBox()` (`#downloadBtn` → direct R2 `FSLv2` + `PixelDrain` API); (2) **`gokuHD`** (`providers/gokuHD/stream.ts`): guarded empty `link` crash and added `filebee`/`filepress` `/api/file/downlaod/` + `downlaod2/` extraction; (3) **`movieBoxWeb`** (`providers/movieBoxWeb/{posts,meta}.ts`): added `/detail/` prefix & selector (`officialmoviebox.com` moved from `/moviesDetail/` to `/detail/`). Bumped versions in `manifest.json`. Remaining failures are external/expected: CF/403/browser-gate (`1cinevood`, `mod`, `kmMovies`, `showbox`, `extraflix`), session/login (`cncverse`, `kartoons`, `netflixMirror`, `primeMirror`, `disneyMirror`, `cncverseV3`), upstream down/placeholder (`sonylivV1` `502`, `pikashowV1`, `animesalt` SPA migration, `dramacool` timeout). | `node build-bundled.js zeefliz gokuHD movieBoxWeb`: **17 modules** (`227.9kb`); `check-provider.cjs`: **`3/3` pass**; `node --test tests/zeefliz-waf.test.cjs tests/moviebox-session.test.cjs`: **`15/15` pass**; `tsc --noEmit`: **0 errors**; live E2E: `zeefliz` (**31** posts, `Avengers: Doomsday` → **2** streams: `FSLv2 Server`, `PixelDrain`), `gokuHD` (**10** posts, **19** eps, `Naruto: Shippuden` → **1** `FilePress` stream), `movieBoxWeb` (**0→154** posts; `Pushpa` `1.38 GB` `1080p`, `Inception [Hindi]` `2.41 GB` `1080p`, `Kalki 2898 AD [Hindi]` `602 MB`, HTTP **`206`**). | Completed (local, not yet pushed) |
| 2026-12-30 | Fix `movieBoxV2` (`v1.3`) Full-Length Playback via `movieBoxWeb` Play V2 | Confirmed `movieBoxWeb v2.18` returns real multi-GB `1080p MP4` streams via `fetchPlayV2` when given the real `/detail/<slug>` `detailPath`, whereas Mobile BFF `play-info` returns the 23s dummy clip (`80da52722ee7de7a4303290af6783424.mp4`). Updated `providers/movieBoxV2/meta.ts` to include `title` in the stream link payload and `providers/movieBoxV2/stream.ts` to fall back cleanly to `../movieBoxWeb/{posts,meta,episodes,stream}` when Mobile BFF yields zero real streams. Bumped `movieBoxV2` to `v1.3` in `manifest.json`. | `node build-bundled.js movieBoxV2`: **4 modules** (`115.7kb`); `check-provider.cjs movieBoxV2`: **pass** (`v1.3`); `node --test tests/movieBoxV2.test.cjs tests/moviebox-session.test.cjs`: **`12/12` pass**; `tsc --noEmit`: **0 errors**; live E2E: `Pushpa` → `2` streams (`1080p`, HTTP **`206`**, **`1.38 GB`**), `Inception [Hindi]` → `2` streams (`1080p`, HTTP **`206`**, **`2.41 GB`**). | Completed (local, not yet pushed) |
| 2026-12-30 | Lazy `BigInt` Fix (`movieBoxWeb/playCrypto.ts`) & Media3 `22004` CDN Probe | Replaced top-level `BigInt` constants in [playCrypto.ts](file:///d:/Downloads/vega-providers-main/providers/movieBoxWeb/playCrypto.ts) with lazy `getP256()` + `typeof BigInt !== "function"` guard so `dist/movieBoxWeb/stream.js` and `dist/movieBoxV2/stream.js` load cleanly in JS engines without `BigInt` (previously crashed with `BI is not a function`). Rebuilt both bundles. Probed live `Pushpa` MP4 (`bcdnxw5.hakunaymatata.com`) and MPD (`sbcdnw2.hakunaymatata.com`) to diagnose Media3 `Error 22004 (ERROR_CODE_IO_BAD_HTTP_STATUS)`: exact `stream.headers` (`Referer`, `Origin`, `okhttp/4.12.0` or Chrome UA, plus `X-MB-Token` on MPD) return **`206`**, **no `Referer`** returns **`429`**, **`ExoPlayer` UA** returns **`428`**, and **MPD without `X-MB-Token` (or sent as `Cookie`)** returns **`403`**. | `node build-bundled.js movieBoxWeb movieBoxV2`: **10 modules** (`179.2kb`); strict VM sandbox (`BigInt`/`URL`/`URLSearchParams`/`TextEncoder`/`TextDecoder`/`crypto` = `undefined`): **`LOAD OK`** on both `dist/movieBoxWeb/stream.js` & `dist/movieBoxV2/stream.js`; `node --test` (`movieBoxV2`, `moviebox-session`, `zeefliz-waf`): **`20/20` pass**; `tsc --noEmit`: **0 errors** in `movieBoxWeb`/`movieBoxV2`; live CDN header matrix verified. Note: `check-provider.cjs` not found at repo root. | Completed (pushed `55cf109`) |
| 2026-12-30 | Fix `movieBoxV2` (`v1.4`) Language Selection, Direct H5 Lookup & VIP Messaging | Fixed 3 issues reported on `movieBoxV2`: (1) [meta.ts](file:///d:/Downloads/vega-providers-main/providers/movieBoxV2/meta.ts) now exposes every `dub` in `linkList` (`Original Audio`, `Hindi dub`, `Tamil dub`, etc. for movies; `Season N • <dub>` for series) with `selectedDubId` ordered first and `vipLocked: true` when `vipInfo.requireMemberType >= 1`. (2) [stream.ts](file:///d:/Downloads/vega-providers-main/providers/movieBoxV2/stream.ts) now resolves the exact `detailPath` directly via `officialmoviebox.com/wefeed-h5api-bff/detail?subjectId=<dub.id>` (keeping the selected dub focused) instead of blindly falling back to unrelated `searchHits[0]` (which previously returned `Percy Jackson` for `Avengers: Doomsday`), and fixes language-aware series fallback + strict normalized title matching. (3) Surfaces an honest `VIP-locked` error when a title has `requireMemberType >= 1` (`Avengers: Doomsday` & `Harry Potter` series are both `isCam: true`, `requireMemberType: 1`, `404` on H5 web — no VIP bypass). Bumped `movieBoxV2` to `v1.4` in `manifest.json` and added regression test in [movieBoxV2.test.cjs](file:///d:/Downloads/vega-providers-main/tests/movieBoxV2.test.cjs). | `node build-bundled.js movieBoxV2`: **4 modules** (`119.7kb`); live E2E: `Inception` (`['Original Audio', 'Hindi dub', 'Tamil dub', 'Telugu dub']`) → **`Hindi dub`** returned **`2` streams** (`mp4` + `mpd`), `Avengers: Doomsday` (`3` dubs) & `Harry Potter` series (`4` dubs) → clear `VIP-locked` error (no unrelated `Percy Jackson` match). | Completed (local, not yet pushed) |
