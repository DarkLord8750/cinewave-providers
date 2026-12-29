import type { Post, ProviderContext } from "../../providers/types";
import {
  DEFAULT_REQUEST_TIMEOUT_MS,
  getApiHeaders,
  safeJsonParse,
} from "../../providers/http";
import { throwProviderError } from "../../providers/providerErrors";

export const BASE_URL = "https://www.eporner.com";
export const API_BASE = `${BASE_URL}/api/v2`;
const PER_PAGE = 30;

export const REQUEST_HEADERS: Record<string, string> = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  Accept:
    "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9",
  Referer: `${BASE_URL}/`,
};

type PostRequest = {
  filter?: string;
  page?: number;
  signal?: AbortSignal;
  providerContext: ProviderContext;
};

type SearchRequest = {
  searchQuery: string;
  page?: number;
  signal?: AbortSignal;
  providerContext: ProviderContext;
};

export interface EpornerThumb {
  src?: string;
}

export interface EpornerApiVideo {
  id?: string;
  title?: string;
  url?: string;
  keywords?: string;
  rate?: string | number;
  length_sec?: number;
  default_thumb?: EpornerThumb;
  thumbs?: EpornerThumb[];
}

export function extractVideoId(rawUrl: string): string {
  const input = String(rawUrl || "").trim();
  if (!input) return "";
  const match = input.match(
    /(?:\/video-|\/hd-porn\/|\/embed\/)([A-Za-z0-9]+)/i,
  );
  if (match?.[1]) return match[1];
  if (/^[A-Za-z0-9]{6,20}$/.test(input)) return input;
  return "";
}

export function normalizeUrl(rawUrl: string): string {
  const trimmed = String(rawUrl || "").trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith("//")) return `https:${trimmed}`;
  try {
    return new URL(trimmed, BASE_URL).href;
  } catch {
    return "";
  }
}

export function mapApiVideosToPosts(videos: unknown): Post[] {
  if (!Array.isArray(videos)) return [];
  const posts = new Map<string, Post>();

  for (const raw of videos) {
    const item = raw as EpornerApiVideo;
    const id = typeof item?.id === "string" ? item.id.trim() : "";
    const title = typeof item?.title === "string" ? item.title.trim() : "";
    const rawLink =
      typeof item?.url === "string" && item.url.trim()
        ? item.url
        : id
          ? `${BASE_URL}/video-${id}/`
          : "";
    const link = normalizeUrl(rawLink);
    const rawImage =
      (typeof item?.default_thumb?.src === "string" && item.default_thumb.src) ||
      (Array.isArray(item?.thumbs) && typeof item.thumbs[0]?.src === "string"
        ? item.thumbs[0].src
        : "");
    const image = normalizeUrl(rawImage);

    if (!title || !link || !image) continue;
    const dedupeKey = id || link;
    if (posts.has(dedupeKey)) continue;

    const parsedRate =
      item?.rate !== undefined && item?.rate !== null
        ? Number.parseFloat(String(item.rate))
        : NaN;

    const post: Post = {
      title,
      link,
      image,
      aspectRatio: 16 / 9,
      type: "movie",
      ...(id ? { id } : {}),
      ...(Number.isFinite(parsedRate) && parsedRate > 0 ? { rating: parsedRate } : {}),
    };
    posts.set(dedupeKey, post);
  }

  return [...posts.values()];
}

function buildSearchUrl(query: string, order: string, page: number): string {
  const safePage = Number.isFinite(page) && page > 0 ? Math.floor(page) : 1;
  const params = new URLSearchParams({
    query: query || "all",
    per_page: String(PER_PAGE),
    page: String(safePage),
    thumbsize: "big",
    order: order || "top-weekly",
    gay: "0",
    lq: "0",
    format: "json",
  });
  return `${API_BASE}/video/search/?${params.toString()}`;
}

function parseFilter(filter: string): { query: string; order: string } {
  const raw = String(filter || "").trim();
  if (!raw) return { query: "all", order: "top-weekly" };

  if (raw.startsWith("api:")) {
    const params = new URLSearchParams(raw.slice(4));
    return {
      query: params.get("query")?.trim() || "all",
      order: params.get("order")?.trim() || "top-weekly",
    };
  }

  if (raw.startsWith("search:")) {
    return {
      query: raw.slice("search:".length).trim() || "all",
      order: "top-weekly",
    };
  }

  const catMatch = raw.match(/\/cat\/([^/?#]+)/i);
  if (catMatch?.[1]) {
    return {
      query: decodeURIComponent(catMatch[1]).replace(/[-_]+/g, " ").trim() || "all",
      order: "top-weekly",
    };
  }

  return { query: raw.replace(/^\/+/, "") || "all", order: "top-weekly" };
}

async function fetchApiPosts(
  url: string,
  signal: AbortSignal | undefined,
  providerContext: ProviderContext,
): Promise<Post[]> {
  const { axios } = providerContext;
  const res = await axios.get<unknown>(url, {
    headers: getApiHeaders(providerContext, { Referer: `${BASE_URL}/` }),
    timeout: DEFAULT_REQUEST_TIMEOUT_MS,
    signal,
  });
  const payload = safeJsonParse<{ videos?: unknown }>(res?.data);
  if (!payload || !Array.isArray(payload.videos)) return [];
  return mapApiVideosToPosts(payload.videos);
}

export const getPosts = async ({
  filter = "api:order=top-weekly",
  page = 1,
  signal,
  providerContext,
}: PostRequest): Promise<Post[]> => {
  try {
    const { query, order } = parseFilter(filter);
    const url = buildSearchUrl(query, order, page);
    return await fetchApiPosts(url, signal, providerContext);
  } catch (err) {
    throwProviderError("Eporner", "posts", err);
  }
};

export const getSearchPosts = async ({
  searchQuery,
  page = 1,
  signal,
  providerContext,
}: SearchRequest): Promise<Post[]> => {
  try {
    const trimmed = String(searchQuery || "").trim();
    if (!trimmed) return [];
    const url = buildSearchUrl(trimmed, "top-weekly", page);
    return await fetchApiPosts(url, signal, providerContext);
  } catch (err) {
    throwProviderError("Eporner", "search posts", err);
  }
};
