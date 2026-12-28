import { DEFAULT_REQUEST_TIMEOUT_MS } from "../http";
import { ProviderContext } from "../types";

export type NewTvOtt = "nf" | "pv" | "hs";
export type NewTvPage = "all" | "movie" | "show";

export const NEWTV_BASE_URL = "https://tv.imgcdn.kim/newtv";
export const NEWTV_REFERER = "https://net90.cc";
export const NEWTV_PLAYER_UA =
  "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36";

const NEWTV_API_UA =
  "Mozilla/5.0 (X11; Linux x86_64; rv:161.0) Gecko/20100101 Firefox/161.0 /OS.GatuNewTV v1.0";

const NEWTV_DISCOVERY_DOMAINS = [
  "https://mobiledetects.com",
  "https://mobiledetect.app",
  "https://mobidetect.art",
  "https://mobidetect.cc",
];

const API_BASE_CACHE_KEY = "nmv2_api_base";
const API_BASE_TTL_MS = 6 * 60 * 60 * 1000;
const TOKEN_CACHE_KEY = "nmv2_usertoken";
const TOKEN_TTL_MS = 6 * 60 * 60 * 1000;
const MAIN_CACHE_TTL_MS = 10 * 60 * 1000;
const TITLE_CACHE_TTL_MS = 30 * 60 * 1000;
const PLACEHOLDER = "------------------";

export const OTT_LABELS: Record<NewTvOtt, string> = {
  nf: "Netflix",
  pv: "Prime Video",
  hs: "Disney+ Hotstar",
};

export interface NewTvTray {
  cate: string;
  ids: string[];
}

export interface NewTvSliderItem {
  id: string;
  img?: string;
  desc?: string;
  title?: string;
}

export interface NewTvMainData {
  ott: NewTvOtt;
  page: NewTvPage;
  imgCdnV: string;
  imgCdnH: string;
  detailsImgCdn: string;
  imgReferer: string;
  slider: NewTvSliderItem[];
  trays: NewTvTray[];
}

export interface NewTvCardMeta {
  id: string;
  title: string;
  type: "movie" | "series";
  year?: number;
  description?: string;
  fetchedAt: number;
}

interface TokenCacheEntry {
  token: string;
  savedAt: number;
}

interface MainCacheEntry {
  data: NewTvMainData;
  savedAt: number;
}

let memoryToken: TokenCacheEntry | null = null;
let inFlightToken: Promise<string> | null = null;
let memoryApiBase: { baseUrl: string; savedAt: number } | null = null;
const mainCache = new Map<string, MainCacheEntry>();
const inFlightMain = new Map<string, Promise<NewTvMainData | null>>();
const cardCache = new Map<string, NewTvCardMeta>();

export function isNewTvOtt(value: string): value is NewTvOtt {
  return value === "nf" || value === "pv" || value === "hs";
}

export function buildNewTvHeaders(
  ott?: NewTvOtt,
  token?: string,
  extra?: Record<string, string>,
): Record<string, string> {
  return {
    "x-requested-with": "NetmirrorNewTV v1.0",
    "User-Agent": NEWTV_API_UA,
    Accept: "application/json",
    ...(ott ? { ott } : {}),
    ...(token ? { usertoken: token } : {}),
    ...(extra || {}),
  };
}

export function hasValidStreamToken(link: string): boolean {
  const match = /[?&]in=([^&#]*)/.exec(String(link || ""));
  if (!match || !match[1]) return false;
  return match[1].toLowerCase().indexOf("unknown") !== 0;
}

export function resolveTemplateUrl(
  template: string | undefined,
  id: string,
  fallback: string,
): string {
  const raw =
    template && template.includes(PLACEHOLDER)
      ? template.replace(PLACEHOLDER, encodeURIComponent(id))
      : fallback.replace(PLACEHOLDER, encodeURIComponent(id));
  if (/^https?:\/\//i.test(raw)) return raw;
  return "";
}

export function getCardPosterUrl(
  ott: NewTvOtt,
  id: string,
  main?: Pick<NewTvMainData, "imgCdnV" | "imgCdnH"> | null,
): string {
  // Verified live: Prime Video /poster/v/<id>.jpg returns 404, while /pv/341/<id>.jpg returns 200.
  if (ott === "pv") {
    return resolveTemplateUrl(
      main?.imgCdnH,
      id,
      `https://imgcdn.kim/pv/341/${PLACEHOLDER}.jpg`,
    );
  }
  if (ott === "hs") {
    return resolveTemplateUrl(
      main?.imgCdnV,
      id,
      `https://imgcdn.kim/hs/v/166/${PLACEHOLDER}.jpg`,
    );
  }
  return resolveTemplateUrl(
    main?.imgCdnV,
    id,
    `https://imgcdn.kim/poster/v/${PLACEHOLDER}.jpg`,
  );
}

export function getDetailBackdropUrl(
  ott: NewTvOtt,
  id: string,
  postData: any,
): string {
  if (ott === "pv") {
    return resolveTemplateUrl(
      postData?.main_poster,
      id,
      `https://imgcdn.kim/pv/341/${PLACEHOLDER}.jpg`,
    );
  }
  if (ott === "hs") {
    return resolveTemplateUrl(
      postData?.main_poster,
      id,
      `https://imgcdn.kim/hs/h/${PLACEHOLDER}.jpg`,
    );
  }
  return resolveTemplateUrl(
    postData?.main_poster,
    id,
    `https://imgcdn.kim/poster/h/${PLACEHOLDER}.jpg`,
  );
}

export function getEpisodeImageUrl(
  ott: NewTvOtt,
  episodeId: string,
  template?: string,
): string {
  // Verified live HTTP 200 across all 3 OTTs:
  // nf: /epimg/150/<id>.jpg, pv: /pvepimg/341/<id>.jpg, hs: /hsepimg/<id>.jpg
  if (ott === "pv") {
    return resolveTemplateUrl(
      template,
      episodeId,
      `https://imgcdn.kim/pvepimg/341/${PLACEHOLDER}.jpg`,
    );
  }
  if (ott === "hs") {
    return resolveTemplateUrl(
      template,
      episodeId,
      `https://imgcdn.kim/hsepimg/${PLACEHOLDER}.jpg`,
    );
  }
  return resolveTemplateUrl(
    template,
    episodeId,
    `https://imgcdn.kim/epimg/150/${PLACEHOLDER}.jpg`,
  );
}

export function makeMetaLink(ott: NewTvOtt, id: string): string {
  return `nmv2|${ott}|${id}`;
}

export function makeMovieLink(ott: NewTvOtt, id: string): string {
  return `nmv2|${ott}|${id}|movie`;
}

export function makeSeasonLink(
  ott: NewTvOtt,
  seasonId: string,
  seasonNumber: number,
  seriesTitle: string,
): string {
  return `nmv2|${ott}|${seasonId}|season|${seasonNumber}|${encodeURIComponent(seriesTitle)}`;
}

export function makeEpisodeLink(
  ott: NewTvOtt,
  episodeId: string,
  seasonNumber: number,
  episodeNumber: number,
): string {
  return `nmv2|${ott}|${episodeId}|ep|${seasonNumber}|${episodeNumber}`;
}

export interface ParsedNewTvLink {
  ott: NewTvOtt;
  id: string;
  kind: "meta" | "movie" | "season" | "ep";
  seasonNumber?: number;
  episodeNumber?: number;
  seriesTitle?: string;
}

export function parseNewTvLink(rawLink: string): ParsedNewTvLink | null {
  const value = String(rawLink || "").trim();
  if (!value.startsWith("nmv2|")) return null;
  const parts = value.split("|");
  const ott = parts[1] || "";
  const id = (parts[2] || "").trim();
  if (!isNewTvOtt(ott) || !id) return null;

  const rawKind = parts[3] || "meta";
  if (rawKind === "movie") return { ott, id, kind: "movie" };
  if (rawKind === "season") {
    const seasonNumber = parseInt(parts[4] || "", 10);
    let seriesTitle = "";
    if (parts[5]) {
      try {
        seriesTitle = decodeURIComponent(parts[5]);
      } catch {
        seriesTitle = parts[5];
      }
    }
    return {
      ott,
      id,
      kind: "season",
      seasonNumber: Number.isFinite(seasonNumber) ? seasonNumber : 1,
      seriesTitle,
    };
  }
  if (rawKind === "ep") {
    const seasonNumber = parseInt(parts[4] || "", 10);
    const episodeNumber = parseInt(parts[5] || "", 10);
    return {
      ott,
      id,
      kind: "ep",
      seasonNumber: Number.isFinite(seasonNumber) ? seasonNumber : undefined,
      episodeNumber: Number.isFinite(episodeNumber) ? episodeNumber : undefined,
    };
  }
  return { ott, id, kind: "meta" };
}

function parseJsonObject(raw: any): any | null {
  if (raw && typeof raw === "object") return raw;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed || trimmed.charAt(0) !== "{") return null;
    try {
      const parsed = JSON.parse(trimmed);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch {
      return null;
    }
  }
  return null;
}

function decodeBase64Ascii(input: string): string {
  const clean = String(input || "").trim();
  if (!clean) return "";
  try {
    if (typeof atob === "function") return atob(clean);
  } catch {
    // Fallback below.
  }
  return "";
}

function normalizeNewTvBaseUrl(rawOriginOrBase: string): string | null {
  const trimmed = String(rawOriginOrBase || "").trim().replace(/\/+$/, "");
  if (!/^https?:\/\/[^/?#]+/i.test(trimmed)) return null;
  return /\/newtv$/i.test(trimmed) ? trimmed : `${trimmed}/newtv`;
}

export async function getNewTvApiBase(
  providerContext: ProviderContext,
  signal?: AbortSignal,
  forceDiscover = false,
): Promise<string> {
  const now = Date.now();
  if (!forceDiscover && memoryApiBase && now - memoryApiBase.savedAt < API_BASE_TTL_MS) {
    return memoryApiBase.baseUrl;
  }

  if (!forceDiscover && providerContext.kvStore) {
    try {
      const stored = await providerContext.kvStore.get<{ baseUrl: string; savedAt: number }>(
        API_BASE_CACHE_KEY,
      );
      const valid = stored && normalizeNewTvBaseUrl(stored.baseUrl);
      if (valid && typeof stored.savedAt === "number" && now - stored.savedAt < API_BASE_TTL_MS) {
        memoryApiBase = { baseUrl: valid, savedAt: stored.savedAt };
        return valid;
      }
    } catch {
      // Fall through to default/discovery.
    }
  }

  if (!forceDiscover) return NEWTV_BASE_URL;

  // On-demand fallback discovery via checknewtv.php (same endpoint as netMirrorCommon.ts).
  for (const domain of NEWTV_DISCOVERY_DOMAINS) {
    try {
      const res = await providerContext.axios.get(`${domain}/checknewtv.php`, {
        headers: buildNewTvHeaders(),
        timeout: 4000,
        signal,
      });
      const body = parseJsonObject(res?.data);
      const decoded = body?.token_hash ? decodeBase64Ascii(String(body.token_hash)) : "";
      const discovered = normalizeNewTvBaseUrl(decoded);
      if (discovered) {
        const entry = { baseUrl: discovered, savedAt: Date.now() };
        memoryApiBase = entry;
        if (providerContext.kvStore) {
          try {
            await providerContext.kvStore.set(API_BASE_CACHE_KEY, entry);
          } catch {
            // Ignore kvStore write failures.
          }
        }
        return discovered;
      }
    } catch {
      // Try next discovery domain.
    }
  }

  return NEWTV_BASE_URL;
}

export async function getNewTvToken(
  providerContext: ProviderContext,
  signal?: AbortSignal,
  forceRefresh = false,
): Promise<string> {
  const now = Date.now();
  if (!forceRefresh && memoryToken && now - memoryToken.savedAt < TOKEN_TTL_MS) {
    return memoryToken.token;
  }

  if (!forceRefresh && providerContext.kvStore) {
    try {
      const stored = await providerContext.kvStore.get<TokenCacheEntry>(
        TOKEN_CACHE_KEY,
      );
      if (
        stored &&
        typeof stored.token === "string" &&
        stored.token &&
        typeof stored.savedAt === "number" &&
        now - stored.savedAt < TOKEN_TTL_MS
      ) {
        memoryToken = stored;
        return stored.token;
      }
    } catch {
      // Ignore kvStore read failures and fetch fresh token.
    }
  }

  if (!forceRefresh && inFlightToken) return inFlightToken;

  const task = (async () => {
    try {
      const baseUrl = await getNewTvApiBase(providerContext, signal, false);
      let res: any;
      try {
        res = await providerContext.axios.get(`${baseUrl}/otp.php`, {
          headers: buildNewTvHeaders(undefined, undefined, { otp: "111111" }),
          timeout: DEFAULT_REQUEST_TIMEOUT_MS,
          signal,
        });
      } catch {
        const freshBase = await getNewTvApiBase(providerContext, signal, true);
        if (freshBase === baseUrl) return "";
        res = await providerContext.axios.get(`${freshBase}/otp.php`, {
          headers: buildNewTvHeaders(undefined, undefined, { otp: "111111" }),
          timeout: DEFAULT_REQUEST_TIMEOUT_MS,
          signal,
        });
      }
      const body = parseJsonObject(res?.data);
      const token =
        body?.status === "ok" && body?.usertoken
          ? String(body.usertoken)
          : "";
      if (token) {
        const entry = { token, savedAt: Date.now() };
        memoryToken = entry;
        if (providerContext.kvStore) {
          try {
            await providerContext.kvStore.set(TOKEN_CACHE_KEY, entry);
          } catch {
            // Ignore kvStore write failures.
          }
        }
      }
      return token;
    } catch {
      return "";
    } finally {
      inFlightToken = null;
    }
  })();

  if (!forceRefresh) inFlightToken = task;
  return task;
}

export async function fetchNewTvJson(
  route: string,
  ott: NewTvOtt,
  params: Record<string, string | number>,
  providerContext: ProviderContext,
  signal?: AbortSignal,
): Promise<any | null> {
  const query = Object.keys(params)
    .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(String(params[k]))}`)
    .join("&");

  for (let attempt = 0; attempt < 2; attempt++) {
    const baseUrl = await getNewTvApiBase(providerContext, signal, false);
    const url = `${baseUrl}/${route}${query ? `?${query}` : ""}`;
    const token = await getNewTvToken(providerContext, signal, attempt === 1);
    if (!token) return null;

    let res: any;
    try {
      res = await providerContext.axios.get(url, {
        headers: buildNewTvHeaders(ott, token),
        timeout: DEFAULT_REQUEST_TIMEOUT_MS,
        signal,
      });
    } catch (err) {
      if (attempt === 0 && !signal?.aborted) {
        const freshBase = await getNewTvApiBase(providerContext, signal, true);
        if (freshBase !== baseUrl) continue;
      }
      throw err;
    }
    const data = parseJsonObject(res?.data);
    if (data && data.status === "otp" && attempt === 0) {
      continue;
    }
    return data ?? null;
  }
  return null;
}

function parseMainPayload(
  ott: NewTvOtt,
  page: NewTvPage,
  data: any,
): NewTvMainData | null {
  if (!data || typeof data !== "object" || !Array.isArray(data.post)) {
    return null;
  }
  const trays: NewTvTray[] = [];
  for (const row of data.post) {
    if (!row || typeof row !== "object") continue;
    const cate = String(row.cate || "").trim();
    const ids = String(row.ids || "")
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean);
    if (!cate || ids.length === 0) continue;
    trays.push({ cate, ids });
  }
  const slider: NewTvSliderItem[] = Array.isArray(data.slider)
    ? data.slider
        .filter((s: any) => s && s.id)
        .map((s: any) => ({
          id: String(s.id).trim(),
          img: typeof s.img === "string" ? s.img : undefined,
          desc: typeof s.desc === "string" ? s.desc : undefined,
          title: typeof s.title === "string" ? s.title : undefined,
        }))
    : [];

  return {
    ott,
    page,
    imgCdnV: typeof data.imgcdn_v === "string" ? data.imgcdn_v : "",
    imgCdnH:
      typeof data.imgcdn_h === "string"
        ? data.imgcdn_h
        : typeof data.imgcdn === "string"
          ? data.imgcdn
          : "",
    detailsImgCdn:
      typeof data.detailsimgcdn === "string" ? data.detailsimgcdn : "",
    imgReferer:
      typeof data.img_referer === "string" && data.img_referer
        ? data.img_referer
        : NEWTV_REFERER,
    slider,
    trays,
  };
}

export async function getNewTvMain(
  ott: NewTvOtt,
  page: NewTvPage,
  providerContext: ProviderContext,
  signal?: AbortSignal,
): Promise<NewTvMainData | null> {
  const key = `${ott}:${page}`;
  const now = Date.now();
  const cached = mainCache.get(key);
  if (cached && now - cached.savedAt < MAIN_CACHE_TTL_MS) {
    return cached.data;
  }

  const pending = inFlightMain.get(key);
  if (pending) return pending;

  const task = (async () => {
    try {
      const data = await fetchNewTvJson(
        "main.php",
        ott,
        { p: page },
        providerContext,
        signal,
      );
      const parsed = parseMainPayload(ott, page, data);
      if (parsed && parsed.trays.length > 0) {
        mainCache.set(key, { data: parsed, savedAt: Date.now() });
        return parsed;
      }
      return null;
    } catch {
      return null;
    } finally {
      inFlightMain.delete(key);
    }
  })();

  inFlightMain.set(key, task);
  return task;
}

export function getCachedCardMeta(
  ott: NewTvOtt,
  id: string,
): NewTvCardMeta | null {
  const entry = cardCache.get(`${ott}:${id}`);
  if (!entry) return null;
  if (Date.now() - entry.fetchedAt > TITLE_CACHE_TTL_MS) {
    cardCache.delete(`${ott}:${id}`);
    return null;
  }
  return entry;
}

export function seedCardTitle(ott: NewTvOtt, id: string, title: string): void {
  const cleanTitle = String(title || "").trim();
  if (!cleanTitle || /^https?:\/\//i.test(cleanTitle)) return;
  const key = `${ott}:${id}`;
  const existing = cardCache.get(key);
  if (existing && existing.title) return;
  cardCache.set(key, {
    id,
    title: cleanTitle,
    type: existing?.type || "movie",
    year: existing?.year,
    description: existing?.description,
    fetchedAt: Date.now(),
  });
}

export function extractPostTitle(data: any): string {
  // Note: on post.php, `data.t` is a tracking widget URL, NOT the title!
  const candidates = [data?.title, data?.title_name];
  for (const c of candidates) {
    if (c === undefined || c === null) continue;
    const text = String(c).trim();
    if (text && !/^https?:\/\//i.test(text)) return text;
  }
  return "";
}

export async function fetchNewTvCardMeta(
  ott: NewTvOtt,
  id: string,
  providerContext: ProviderContext,
  signal?: AbortSignal,
): Promise<NewTvCardMeta | null> {
  const cached = getCachedCardMeta(ott, id);
  if (cached && cached.title) return cached;

  try {
    const data = await fetchNewTvJson(
      "post.php",
      ott,
      { id },
      providerContext,
      signal,
    );
    if (!data || data.error) return null;
    const title = extractPostTitle(data);
    if (!title) return null;
    const yearNum = parseInt(String(data.year || ""), 10);
    const entry: NewTvCardMeta = {
      id,
      title,
      type: data.type === "m" ? "movie" : "series",
      ...(Number.isFinite(yearNum) && yearNum > 1900 && yearNum < 2100
        ? { year: yearNum }
        : {}),
      ...(typeof data.desc === "string" && data.desc.trim()
        ? { description: data.desc.trim() }
        : {}),
      fetchedAt: Date.now(),
    };
    cardCache.set(`${ott}:${id}`, entry);
    return entry;
  } catch {
    return null;
  }
}

export async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const workerCount = Math.max(1, Math.min(limit, items.length));
  const workers = Array.from({ length: workerCount }, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i);
    }
  });
  await Promise.all(workers);
  return results;
}

export function resetNewTvCachesForTest(): void {
  memoryToken = null;
  inFlightToken = null;
  memoryApiBase = null;
  mainCache.clear();
  inFlightMain.clear();
  cardCache.clear();
}
