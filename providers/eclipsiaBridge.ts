import { DEFAULT_REQUEST_TIMEOUT_MS } from "./http";
import { getCinemetaMeta } from "./getCinemetaMeta";
import { ProviderContext, Stream, TextTracks } from "./types";

export interface EclipsiaScraperEntry {
  id: string;
  name: string;
  description?: string;
  run: (
    fetchImpl: any,
    tmdbId: string,
    mediaType: string,
    season?: number,
    episode?: number,
  ) => Promise<any[]>;
}

const ZERO_WIDTH_RE = /[\u200B-\u200D\uFEFF]/g;

function normalizeHeaders(input: any): Record<string, string> {
  const out: Record<string, string> = {};
  if (!input || typeof input !== "object") return out;
  if (typeof input.forEach === "function") {
    input.forEach((v: unknown, k: unknown) => {
      if (v !== undefined && v !== null) out[String(k)] = String(v);
    });
    return out;
  }
  if (Array.isArray(input)) {
    for (const pair of input) {
      if (Array.isArray(pair) && pair.length >= 2) {
        out[String(pair[0])] = String(pair[1]);
      }
    }
    return out;
  }
  for (const [k, v] of Object.entries(input)) {
    if (v !== undefined && v !== null) {
      out[k] = Array.isArray(v) ? v.join(", ") : String(v);
    }
  }
  return out;
}

function lowercaseHeaders(input: any): Record<string, string> {
  const out: Record<string, string> = {};
  const normalized = normalizeHeaders(input);
  for (const [k, v] of Object.entries(normalized)) {
    out[k.toLowerCase()] = v;
  }
  return out;
}

function stringToUtf8Bytes(str: string): Uint8Array {
  if (typeof TextEncoder !== "undefined") {
    return new TextEncoder().encode(str);
  }
  const bytes: number[] = [];
  for (let i = 0; i < str.length; i++) {
    let code = str.charCodeAt(i);
    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < str.length) {
      const next = str.charCodeAt(++i);
      code = 0x10000 + ((code & 0x3ff) << 10) + (next & 0x3ff);
      bytes.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f),
      );
    } else {
      bytes.push(
        0xe0 | (code >> 12),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f),
      );
    }
  }
  return new Uint8Array(bytes);
}

function buildFetchResponse(res: any, fallbackUrl: string) {
  const status = typeof res?.status === "number" ? res.status : 0;
  const statusText = typeof res?.statusText === "string" ? res.statusText : "";
  const hdrs = lowercaseHeaders(res?.headers);
  const responseUrl =
    (typeof res?.request?.res?.responseUrl === "string" &&
      res.request.res.responseUrl) ||
    (typeof res?.request?.responseURL === "string" && res.request.responseURL) ||
    (typeof res?.url === "string" && res.url) ||
    fallbackUrl;

  const getTextSync = (): string => {
    const raw = res?.data;
    if (raw === undefined || raw === null) return "";
    if (typeof raw === "string") return raw;
    if (raw instanceof ArrayBuffer) {
      if (typeof TextDecoder !== "undefined") {
        return new TextDecoder("utf-8").decode(new Uint8Array(raw));
      }
      const bytes = new Uint8Array(raw);
      let out = "";
      for (let i = 0; i < bytes.length; i++) out += String.fromCharCode(bytes[i]);
      return out;
    }
    try {
      return JSON.stringify(raw);
    } catch {
      return String(raw);
    }
  };

  const make = (): any => ({
    ok: status >= 200 && status < 300,
    status,
    statusText,
    url: responseUrl,
    headers: {
      get: (name: string) => {
        const v = hdrs[String(name || "").toLowerCase()];
        return v === undefined ? null : v;
      },
      has: (name: string) =>
        hdrs[String(name || "").toLowerCase()] !== undefined,
      forEach: (cb: (value: string, key: string) => void) => {
        for (const [k, v] of Object.entries(hdrs)) cb(v, k);
      },
    },
    clone: () => make(),
    text: () => Promise.resolve(getTextSync()),
    json: () => {
      try {
        const raw = res?.data;
        if (raw && typeof raw === "object" && !(raw instanceof ArrayBuffer)) {
          return Promise.resolve(raw);
        }
        const t = getTextSync();
        return Promise.resolve(t ? JSON.parse(t) : null);
      } catch {
        return Promise.resolve(null);
      }
    },
    arrayBuffer: () => {
      const raw = res?.data;
      if (raw instanceof ArrayBuffer) return Promise.resolve(raw);
      if (raw && ArrayBuffer.isView(raw)) {
        return Promise.resolve(
          raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength),
        );
      }
      return Promise.resolve(stringToUtf8Bytes(getTextSync()).buffer);
    },
  });

  return make();
}

/**
 * Returns a Fetch-API compatible function backed exclusively by
 * `providerContext.axios` so CloudStream/Eclipsia JS scrapers obey the
 * CineWave sandbox rules without calling global `fetch`.
 */
export function createAxiosFetch(
  providerContext: ProviderContext,
  signal?: AbortSignal,
  timeoutMs: number = DEFAULT_REQUEST_TIMEOUT_MS,
) {
  const { axios } = providerContext;
  return async (input: any, opts?: any) => {
    const url =
      input && typeof input === "object" && input.url
        ? String(input.url)
        : String(input || "");
    const method = String(
      opts?.method || (input && input.method) || "GET",
    ).toUpperCase();
    const headers = normalizeHeaders(opts?.headers || (input && input.headers));
    const redirect = String(opts?.redirect || "follow").toLowerCase();
    const body = opts?.body;
    const data =
      body === undefined || body === null
        ? undefined
        : typeof URLSearchParams !== "undefined" &&
            body instanceof URLSearchParams
          ? body.toString()
          : body;

    try {
      const config: any = {
        url,
        method,
        headers,
        timeout: opts?.timeout || timeoutMs,
        signal,
        validateStatus: () => true,
        transformResponse: [(d: any) => d],
        maxRedirects: redirect === "manual" ? 0 : 5,
      };
      if (data !== undefined && method !== "GET" && method !== "HEAD") {
        config.data = data;
      }
      const res = await axios.request(config);
      return buildFetchResponse(res, url);
    } catch (err: any) {
      if (err?.response) {
        return buildFetchResponse(err.response, url);
      }
      return buildFetchResponse(
        {
          status: 0,
          statusText: String(err?.message || err || "network error"),
          headers: {},
          data: "",
        },
        url,
      );
    }
  };
}

function cleanLabel(raw: unknown): string {
  return String(raw || "")
    .replace(ZERO_WIDTH_RE, "")
    .replace(/\s+/g, " ")
    .trim();
}

function inferStreamType(url: string, rawType?: unknown): string {
  const hint = String(rawType || "").toLowerCase().trim();
  if (hint === "m3u8" || hint === "hls") return "m3u8";
  if (hint === "mpd" || hint === "dash") return "dash";
  if (hint === "mkv") return "mkv";
  if (hint === "mp4") return "mp4";

  const clean = url.split(/[?#]/)[0].toLowerCase();
  if (clean.endsWith(".m3u8") || clean.includes("/hls/")) return "m3u8";
  if (clean.endsWith(".mpd")) return "dash";
  if (clean.endsWith(".mkv")) return "mkv";
  if (clean.endsWith(".webm")) return "webm";
  return "mp4";
}

function inferQuality(rawQuality: unknown, label: string): string {
  const source = `${String(rawQuality || "")} ${label}`;
  const m = source.match(/\b(2160|1440|1080|720|540|480|360)p?\b/i);
  if (m) return m[1];
  if (/\b4k|uhd\b/i.test(source)) return "2160";
  return "auto";
}

function mapSubtitles(rawSubs: unknown): TextTracks | undefined {
  if (!Array.isArray(rawSubs) || rawSubs.length === 0) return undefined;
  const subs: TextTracks = [];
  const seen = new Set<string>();
  for (const s of rawSubs) {
    const uri = String(s?.url || s?.uri || s?.file || "").trim();
    if (!uri || !/^https?:\/\//i.test(uri) || seen.has(uri)) continue;
    seen.add(uri);
    const title = cleanLabel(s?.label || s?.title || s?.lang || s?.language || "Subtitle");
    const language = String(s?.language || s?.lang || title || "und")
      .trim()
      .toLowerCase();
    const lower = uri.toLowerCase();
    const type: TextTracks[number]["type"] = lower.includes(".srt")
      ? "application/x-subrip"
      : lower.includes(".ttml") || lower.includes(".xml")
        ? "application/ttml+xml"
        : "text/vtt";
    subs.push({ title, language, type, uri });
  }
  return subs.length > 0 ? subs : undefined;
}

export function normalizeEclipsiaStreams(
  rawList: unknown,
  fallbackServer: string,
): Stream[] {
  if (!Array.isArray(rawList)) return [];
  const out: Stream[] = [];
  const seen = new Set<string>();

  for (const item of rawList) {
    if (!item || typeof item !== "object") continue;
    const url = String((item as any).url || (item as any).link || "").trim();
    if (!/^https?:\/\//i.test(url)) continue;
    if (/\.html?(?:[?#]|$)/i.test(url)) continue;
    if (seen.has(url)) continue;
    seen.add(url);

    const name = cleanLabel((item as any).name || (item as any).server);
    const title = cleanLabel((item as any).title);
    const server = name || title || fallbackServer;
    const type = inferStreamType(url, (item as any).type);
    const quality = inferQuality((item as any).quality, `${server} ${title}`);
    const headers = normalizeHeaders((item as any).headers);
    const subtitles = mapSubtitles((item as any).subtitles || (item as any).tracks);

    const stream: Stream = {
      server,
      link: url,
      type,
      quality,
      ...(Object.keys(headers).length > 0 ? { headers } : {}),
      ...(subtitles ? { subtitles } : {}),
    };
    out.push(stream);
  }

  return out;
}

export interface ParsedStreamPayload {
  tmdbId: string;
  imdbId: string;
  mediaType: "movie" | "tv";
  season?: number;
  episode?: number;
  title?: string;
}

export async function resolveEclipsiaPayload(
  link: string,
  rawType: string | undefined,
  providerContext: ProviderContext,
): Promise<ParsedStreamPayload | null> {
  let parsed: any = null;
  try {
    parsed = JSON.parse(link);
  } catch {
    const imdbMatch = String(link || "").match(/tt\d+/i);
    if (imdbMatch) {
      parsed = { imdbId: imdbMatch[0], type: rawType || "movie" };
    }
  }
  if (!parsed || typeof parsed !== "object") return null;

  const isSeries =
    /series|tv|show/i.test(String(parsed.type || rawType || "")) ||
    (parsed.season !== undefined &&
      parsed.season !== "" &&
      parsed.episode !== undefined &&
      parsed.episode !== "");
  const mediaType: "movie" | "tv" = isSeries ? "tv" : "movie";
  const season = isSeries ? Number(parsed.season) || 1 : undefined;
  const episode = isSeries ? Number(parsed.episode) || 1 : undefined;
  const imdbId = String(parsed.imdbId || "").trim();
  let tmdbId = String(parsed.tmdbId || "").trim();

  if (!/^\d+$/.test(tmdbId) && /^tt\d+$/i.test(imdbId)) {
    try {
      const meta = await getCinemetaMeta(
        imdbId,
        isSeries ? "series" : "movie",
        providerContext,
      );
      if (meta?.moviedb_id) {
        tmdbId = String(meta.moviedb_id);
      }
    } catch {
      // Leave tmdbId empty if Cinemeta lookup fails
    }
  }

  if (!/^\d+$/.test(tmdbId)) return null;

  return {
    tmdbId,
    imdbId,
    mediaType,
    ...(isSeries ? { season, episode } : {}),
    ...(parsed.title ? { title: String(parsed.title) } : {}),
  };
}

function qualityScore(q?: string): number {
  const n = parseInt(String(q || "0"), 10);
  return Number.isFinite(n) ? n : 0;
}

export async function runEclipsiaScrapers(
  scrapers: EclipsiaScraperEntry[],
  payload: ParsedStreamPayload,
  providerContext: ProviderContext,
  signal?: AbortSignal,
  options?: {
    concurrency?: number;
    perScraperTimeoutMs?: number;
    isDownload?: boolean;
  },
): Promise<Stream[]> {
  if (!scrapers.length) return [];
  const concurrency = Math.max(1, options?.concurrency ?? 5);
  const perScraperTimeoutMs = options?.perScraperTimeoutMs ?? 10000;
  const axiosFetch = createAxiosFetch(
    providerContext,
    signal,
    perScraperTimeoutMs,
  );

  const collected: Stream[] = [];
  const seenUrls = new Set<string>();
  let cursor = 0;

  const runOne = async (scraper: EclipsiaScraperEntry) => {
    if (signal?.aborted) return;
    let timer: any;
    try {
      const rawPromise = Promise.resolve(
        scraper.run(
          axiosFetch,
          payload.tmdbId,
          payload.mediaType,
          payload.season,
          payload.episode,
        ),
      );
      const timeoutPromise = new Promise<any[]>((resolve) => {
        timer = setTimeout(() => resolve([]), perScraperTimeoutMs);
      });
      const raw = await Promise.race([rawPromise, timeoutPromise]);
      const normalized = normalizeEclipsiaStreams(raw, scraper.name);
      for (const stream of normalized) {
        if (seenUrls.has(stream.link)) continue;
        seenUrls.add(stream.link);
        collected.push(stream);
      }
    } catch {
      // Isolate individual scraper errors so healthy scrapers still return
    } finally {
      if (timer) clearTimeout(timer);
    }
  };

  const workers = Array.from(
    { length: Math.min(concurrency, scrapers.length) },
    async () => {
      while (cursor < scrapers.length && !signal?.aborted) {
        const s = scrapers[cursor++];
        await runOne(s);
      }
    },
  );

  await Promise.all(workers);

  collected.sort((a, b) => {
    if (options?.isDownload) {
      const aDirect = a.type === "mp4" || a.type === "mkv" ? 1 : 0;
      const bDirect = b.type === "mp4" || b.type === "mkv" ? 1 : 0;
      if (aDirect !== bDirect) return bDirect - aDirect;
    } else {
      const aHls = a.type === "m3u8" ? 1 : 0;
      const bHls = b.type === "m3u8" ? 1 : 0;
      if (aHls !== bHls) return bHls - aHls;
    }
    return qualityScore(b.quality) - qualityScore(a.quality);
  });

  return collected;
}
