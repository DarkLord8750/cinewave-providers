import { DEFAULT_REQUEST_TIMEOUT_MS } from "../providers/http";
import { throwProviderError } from "../providers/providerErrors";
import { Info, Post, ProviderContext, Stream, TextTracks } from "../providers/types";

export const CXXX_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

export interface CxxxRequestOptions {
  referer?: string;
  headers?: Record<string, string>;
  cookie?: string;
  signal?: AbortSignal;
  timeout?: number;
  responseType?: "text" | "json" | "arraybuffer";
}

export interface CxxxResponse {
  status: number;
  text: string;
  data: any;
  headers: Record<string, string>;
  url: string;
}

export function cleanText(value: unknown): string {
  return String(value ?? "")
    .replace(/\uFEFF/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function absUrl(raw: unknown, base: string): string {
  const input = String(raw ?? "").trim();
  if (!input) return "";
  if (/^(javascript:|data:|mailto:|tel:|#)/i.test(input)) return "";
  if (input.startsWith("//")) return `https:${input}`;
  if (/^https?:\/\//i.test(input)) return input;
  const originMatch = /^(https?:\/\/[^/?#]+)/i.exec(String(base || "").trim());
  const origin = originMatch ? originMatch[1] : "";
  if (!origin) return "";
  if (input.startsWith("/")) return `${origin}${input}`;
  const cleanBase = String(base || "").split(/[?#]/)[0];
  const dir = cleanBase.slice(0, cleanBase.lastIndexOf("/") + 1) || `${origin}/`;
  return `${dir}${input}`;
}

export function getOrigin(rawUrl: string): string {
  const match = /^(https?:\/\/[^/?#]+)/i.exec(String(rawUrl || "").trim());
  return match ? match[1] : "";
}

export function isCloudflareBlock(status: number, body: string): boolean {
  if (status === 403 || status === 503 || status === 429) {
    if (
      /cf-browser-verification|challenges\.cloudflare\.com|just a moment|__cf_chl_opt|cf-turnstile|attention required! \| cloudflare/i.test(
        body,
      )
    ) {
      return true;
    }
  }
  return false;
}

export function buildCxxxHeaders(
  url: string,
  opts?: CxxxRequestOptions,
): Record<string, string> {
  const origin = getOrigin(opts?.referer || url);
  return {
    "User-Agent": CXXX_UA,
    Accept:
      "text/html,application/xhtml+xml,application/xml;q=0.9,application/json,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
    ...(opts?.referer ? { Referer: opts.referer } : origin ? { Referer: `${origin}/` } : {}),
    ...(opts?.cookie ? { Cookie: opts.cookie } : {}),
    ...(opts?.headers || {}),
  };
}

function normalizeRespHeaders(raw: any): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [k, v] of Object.entries(raw)) {
    if (v !== undefined && v !== null) {
      out[k.toLowerCase()] = Array.isArray(v) ? v.join(", ") : String(v);
    }
  }
  return out;
}

export function parseJsonSafe<T = any>(raw: unknown): T | null {
  if (raw && typeof raw === "object") return raw as T;
  if (typeof raw !== "string") return null;
  const trimmed = raw.replace(/^\uFEFF/, "").trim();
  if (!trimmed || (trimmed[0] !== "{" && trimmed[0] !== "[")) return null;
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    return null;
  }
}

export async function cxxxGet(
  providerContext: ProviderContext,
  url: string,
  opts?: CxxxRequestOptions,
): Promise<CxxxResponse> {
  const res = await providerContext.axios.get(url, {
    headers: buildCxxxHeaders(url, opts),
    timeout: opts?.timeout || DEFAULT_REQUEST_TIMEOUT_MS,
    signal: opts?.signal,
    validateStatus: () => true,
    ...(opts?.responseType ? { responseType: opts.responseType } : {}),
  });
  const status = typeof res?.status === "number" ? res.status : 0;
  const data = res?.data;
  const text =
    typeof data === "string"
      ? data
      : data && typeof data === "object"
        ? (() => {
            try {
              return JSON.stringify(data);
            } catch {
              return "";
            }
          })()
        : "";
  const finalUrl =
    (typeof res?.request?.res?.responseUrl === "string" &&
      res.request.res.responseUrl) ||
    (typeof res?.request?.responseURL === "string" && res.request.responseURL) ||
    url;
  return {
    status,
    text,
    data,
    headers: normalizeRespHeaders(res?.headers),
    url: finalUrl,
  };
}

export async function cxxxPost(
  providerContext: ProviderContext,
  url: string,
  body: any,
  opts?: CxxxRequestOptions,
): Promise<CxxxResponse> {
  const headers = buildCxxxHeaders(url, opts);
  const res = await providerContext.axios.post(url, body, {
    headers,
    timeout: opts?.timeout || DEFAULT_REQUEST_TIMEOUT_MS,
    signal: opts?.signal,
    validateStatus: () => true,
  });
  const status = typeof res?.status === "number" ? res.status : 0;
  const data = res?.data;
  const text =
    typeof data === "string"
      ? data
      : data && typeof data === "object"
        ? (() => {
            try {
              return JSON.stringify(data);
            } catch {
              return "";
            }
          })()
        : "";
  const finalUrl =
    (typeof res?.request?.res?.responseUrl === "string" &&
      res.request.res.responseUrl) ||
    (typeof res?.request?.responseURL === "string" && res.request.responseURL) ||
    url;
  return {
    status,
    text,
    data,
    headers: normalizeRespHeaders(res?.headers),
    url: finalUrl,
  };
}

export async function cxxxGetHtml(
  providerContext: ProviderContext,
  url: string,
  opts?: CxxxRequestOptions,
): Promise<string> {
  const res = await cxxxGet(providerContext, url, opts);
  if (isCloudflareBlock(res.status, res.text)) {
    throw new Error("Cloudflare verification required for this source.");
  }
  if (res.status < 200 || res.status >= 400) {
    throw new Error(`HTTP ${res.status || "error"} loading ${getOrigin(url)}`);
  }
  return res.text;
}

export async function cxxxGetJson<T = any>(
  providerContext: ProviderContext,
  url: string,
  opts?: CxxxRequestOptions,
): Promise<T | null> {
  const res = await cxxxGet(providerContext, url, opts);
  if (isCloudflareBlock(res.status, res.text)) {
    throw new Error("Cloudflare verification required for this source.");
  }
  if (res.status < 200 || res.status >= 400) return null;
  return parseJsonSafe<T>(res.data ?? res.text);
}

export function getImgSrc(el: any, base: string): string {
  if (!el || typeof el.attr !== "function") return "";
  const candidates = [
    el.attr("data-src"),
    el.attr("data-lazy-src"),
    el.attr("data-original"),
    el.attr("data-thumb_url"),
    el.attr("data-mediumthumb"),
    el.attr("data-thumb"),
    el.attr("data-img"),
    el.attr("data-poster"),
    el.attr("data-srcset")?.split(",")[0]?.trim()?.split(/\s+/)[0],
    el.attr("srcset")?.split(",")[0]?.trim()?.split(/\s+/)[0],
    el.attr("src"),
  ];
  for (const c of candidates) {
    const val = String(c || "").trim();
    if (!val || /^data:/i.test(val) || /blank\.|pixel\.|spacer\.|loading\.|placeholder\./i.test(val)) {
      continue;
    }
    const resolved = absUrl(val, base);
    if (resolved) return resolved;
  }
  return "";
}

export function dedupeCxxxPosts(posts: Post[]): Post[] {
  const seen = new Set<string>();
  const out: Post[] = [];
  for (const p of posts) {
    if (!p || !p.link || !p.title) continue;
    if (seen.has(p.link)) continue;
    seen.add(p.link);
    out.push({
      ...p,
      title: cleanText(p.title),
    });
  }
  return out;
}

export function inferQuality(text: unknown): string {
  const s = String(text || "");
  const m = /\b(2160|1440|1080|720|540|480|360|240)p?\b/i.exec(s);
  if (m) return m[1];
  if (/\b4k|uhd\b/i.test(s)) return "2160";
  if (/\bfhd|full\s*hd\b/i.test(s)) return "1080";
  if (/\bhd\b/i.test(s)) return "720";
  return "auto";
}

export function inferStreamType(url: string, hint?: string): string {
  const h = String(hint || "").toLowerCase();
  if (h === "m3u8" || h === "hls") return "m3u8";
  if (h === "mp4" || h === "video") return "mp4";
  if (h === "mkv") return "mkv";
  if (h === "mpd" || h === "dash") return "dash";
  const path = url.split(/[?#]/)[0].toLowerCase();
  if (path.endsWith(".m3u8") || /\.m3u8\b/i.test(url) || /\/hls\//i.test(path)) {
    return "m3u8";
  }
  if (path.endsWith(".mpd")) return "dash";
  if (path.endsWith(".mkv")) return "mkv";
  if (path.endsWith(".webm")) return "webm";
  return "mp4";
}

export function dedupeCxxxStreams(streams: Stream[]): Stream[] {
  const seen = new Set<string>();
  const out: Stream[] = [];
  for (const s of streams) {
    const link = String(s?.link || "").trim();
    if (!/^https?:\/\//i.test(link)) continue;
    if (/\.html?(?:[?#]|$)/i.test(link)) continue;
    if (seen.has(link)) continue;
    seen.add(link);
    out.push({
      ...s,
      link,
      type: s.type || inferStreamType(link),
      quality: s.quality || inferQuality(`${s.server} ${link}`),
    });
  }
  out.sort((a, b) => {
    const qa = parseInt(a.quality || "0", 10) || 0;
    const qb = parseInt(b.quality || "0", 10) || 0;
    return qb - qa;
  });
  return out;
}

export function makeMovieMeta(params: {
  title: string;
  link: string;
  image?: string;
  poster?: string;
  synopsis?: string;
  tags?: string[];
  cast?: string[];
  rating?: string;
  quality?: string;
}): Info {
  const cleanTitle = cleanText(params.title) || "Video";
  const img = params.image || params.poster || "";
  const poster = params.poster || params.image || "";
  return {
    title: cleanTitle,
    synopsis: cleanText(params.synopsis || cleanTitle),
    image: img,
    ...(poster ? { poster } : {}),
    imdbId: "",
    type: "movie",
    ...(params.tags && params.tags.length > 0 ? { tags: params.tags.slice(0, 15) } : {}),
    ...(params.cast && params.cast.length > 0 ? { cast: params.cast.slice(0, 15) } : {}),
    ...(params.rating ? { rating: cleanText(params.rating) } : {}),
    linkList: [
      {
        title: "Watch",
        ...(params.quality ? { quality: params.quality } : {}),
        directLinks: [
          {
            title: "Play",
            link: params.link,
            type: "movie",
          },
        ],
      },
    ],
  };
}

export function parseOgMeta($: any, url: string): {
  title: string;
  image: string;
  description: string;
} {
  const title = cleanText(
    $('meta[property="og:title"]').attr("content") ||
      $('meta[name="twitter:title"]').attr("content") ||
      $("h1").first().text() ||
      $("title").first().text(),
  );
  const image = absUrl(
    $('meta[property="og:image"]').attr("content") ||
      $('meta[name="twitter:image"]').attr("content") ||
      $("video").first().attr("poster") ||
      "",
    url,
  );
  const description = cleanText(
    $('meta[property="og:description"]').attr("content") ||
      $('meta[name="description"]').attr("content") ||
      title,
  );
  return { title, image, description };
}

/**
 * Pure-JS Dean Edwards p,a,c,k,e,d unpacker (zero eval / Function).
 */
export function unpackAllPackedJs(source: string): string {
  const blocks: string[] = [];
  const packRe =
    /eval\s*\(\s*function\s*\(\s*p\s*,\s*a\s*,\s*c\s*,\s*k\s*,\s*e\s*,\s*[rd]\s*\)\s*\{[\s\S]*?\}\s*\(\s*('(?:\\'|[^'])*'|"(?:\\"|[^"])*")\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*('(?:\\'|[^'])*'|"(?:\\"|[^"])*")\s*\.split\s*\(\s*['"]\|['"]\s*\)/gi;

  const toBase = (num: number, radix: number): string => {
    const chars =
      "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
    if (radix <= 36) return num.toString(radix);
    let n = num;
    let out = "";
    if (n === 0) return "0";
    while (n > 0) {
      out = chars[n % radix] + out;
      n = Math.floor(n / radix);
    }
    return out;
  };

  let match: RegExpExecArray | null;
  while ((match = packRe.exec(source)) !== null) {
    try {
      const payloadRaw = match[1].slice(1, -1);
      const payload = payloadRaw
        .replace(/\\'/g, "'")
        .replace(/\\"/g, '"')
        .replace(/\\\\/g, "\\");
      const radix = parseInt(match[2], 10);
      const count = parseInt(match[3], 10);
      const dictRaw = match[4].slice(1, -1).replace(/\\'/g, "'").replace(/\\"/g, '"');
      const dict = dictRaw.split("|");
      if (!radix || radix < 2 || radix > 62 || count > 20000) continue;

      const lookup: Record<string, string> = {};
      for (let i = 0; i < count; i++) {
        const key = toBase(i, radix);
        lookup[key] = dict[i] ? dict[i] : key;
      }
      const unpacked = payload.replace(/\b\w+\b/g, (tok) =>
        Object.prototype.hasOwnProperty.call(lookup, tok) ? lookup[tok] : tok,
      );
      blocks.push(unpacked);
    } catch {
      // Skip malformed packed block.
    }
  }
  return blocks.join("\n");
}

export function extractDirectMediaFromText(
  text: string,
  baseUrl: string,
  serverName: string,
  referer?: string,
): Stream[] {
  const combined = `${text}\n${unpackAllPackedJs(text)}`;
  const normalized = combined.replace(/\\\//g, "/").replace(/\\u0026/gi, "&").replace(/&amp;/g, "&");
  const ref = referer || `${getOrigin(baseUrl)}/`;
  const origin = getOrigin(ref);
  const headers: Record<string, string> = {
    "User-Agent": CXXX_UA,
    ...(ref ? { Referer: ref } : {}),
    ...(origin ? { Origin: origin } : {}),
  };
  const found: Stream[] = [];

  const urlRe =
    /https?:\/\/[^"'\\<>\s)]+?\.(?:m3u8|mp4|webm|mkv)(?:\?[^"'\\<>\s)]*)?/gi;
  let m: RegExpExecArray | null;
  while ((m = urlRe.exec(normalized)) !== null) {
    const u = m[0].replace(/['",;\]}]+$/, "");
    if (/\.(?:jpg|jpeg|png|webp|gif|svg|css|js)(?:[?#]|$)/i.test(u)) continue;
    if (/preview|trailer|sample|thumb|sprite|teaser|blank\./i.test(u)) continue;
    const type = inferStreamType(u);
    const quality = inferQuality(u);
    found.push({
      server: quality !== "auto" ? `${serverName} (${quality}p)` : serverName,
      link: u,
      type,
      quality,
      headers,
    });
  }

  return dedupeCxxxStreams(found);
}

export function extractSubtitlesFromText(text: string, baseUrl: string): TextTracks | undefined {
  const subs: TextTracks = [];
  const seen = new Set<string>();
  const re = /https?:\/\/[^"'\\<>\s)]+?\.(?:vtt|srt)(?:\?[^"'\\<>\s)]*)?/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text.replace(/\\\//g, "/"))) !== null) {
    const uri = absUrl(m[0], baseUrl);
    if (!uri || seen.has(uri)) continue;
    seen.add(uri);
    const lower = uri.toLowerCase();
    subs.push({
      title: "Subtitle",
      language: "en",
      type: lower.includes(".srt") ? "application/x-subrip" : "text/vtt",
      uri,
    });
  }
  return subs.length > 0 ? subs : undefined;
}

export function handleCxxxStreamError(
  providerName: string,
  err: unknown,
): never {
  throwProviderError(providerName, "stream", err);
}

export function makeSimpleSearchPosts(
  providerContext: ProviderContext,
  $: any,
  selector: string,
  baseUrl: string,
  parseItem: (el: any, $: any, baseUrl: string) => Post | null,
): Post[] {
  const posts: Post[] = [];
  $(selector).each((_: number, elem: any) => {
    const item = parseItem($(elem), $, baseUrl);
    if (item && item.title && item.link) posts.push(item);
  });
  return dedupeCxxxPosts(posts);
}
