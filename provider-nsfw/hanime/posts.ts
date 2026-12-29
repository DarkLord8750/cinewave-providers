import {
  CXXX_UA,
  cxxxGetHtml,
  cxxxPost,
  dedupeCxxxPosts,
  parseJsonSafe,
} from "../cxxxCommon";
import { Post, ProviderContext } from "../../providers/types";

const BASE_URL = "https://hanime.tv";
const SEARCH_API = "https://search.htv-services.com/";

interface HanimeVideoItem {
  id: number;
  name: string;
  slug: string;
  released_at_unix?: number;
  released_at?: number;
  poster_url?: string;
  cover_url?: string;
}

function cleanSeriesTitle(raw: string): string {
  const title = String(raw || "").trim();
  if (!title) return "";
  if (title.includes(" Ep ")) {
    return title.split(" Ep ")[0].trim();
  }
  const parts = title.split(/\s+/);
  if (parts.length > 1 && /^\d+$/.test(parts[parts.length - 1])) {
    return parts.slice(0, -1).join(" ").trim();
  }
  return title;
}

function unixToYear(ts?: number): number | undefined {
  if (!ts || !Number.isFinite(ts)) return undefined;
  const year = new Date(ts * 1000).getUTCFullYear();
  return Number.isFinite(year) && year > 1900 ? year : undefined;
}

function toPost(item: HanimeVideoItem): Post | null {
  if (!item?.id || !item?.name || !item?.slug) return null;
  const title = cleanSeriesTitle(item.name);
  if (!title) return null;
  const image = item.cover_url || item.poster_url || "";
  return {
    title,
    link: `${BASE_URL}/videos/hentai/${item.slug}?id=${item.id}&title=${encodeURIComponent(title)}`,
    image,
    year: unixToYear(item.released_at_unix || item.released_at),
  };
}

async function querySearchApi(
  providerContext: ProviderContext,
  opts: {
    searchText: string;
    orderBy: string;
    ordering: string;
    page: number;
    signal?: AbortSignal;
  },
): Promise<Post[]> {
  const body = JSON.stringify({
    search_text: opts.searchText,
    tags: [],
    tags_mode: "AND",
    brands: [],
    blacklist: [],
    order_by: opts.orderBy,
    ordering: opts.ordering,
    page: Math.max(0, (opts.page || 1) - 1),
  });

  const res = await cxxxPost(providerContext, SEARCH_API, body, {
    referer: `${BASE_URL}/`,
    signal: opts.signal,
    headers: {
      Origin: BASE_URL,
      "Content-Type": "application/json;charset=UTF-8",
      Accept: "application/json, text/plain, */*",
      "User-Agent": CXXX_UA,
    },
  });

  if (res.status < 200 || res.status >= 400) return [];
  const parsed = parseJsonSafe<any>(res.data ?? res.text);
  let list: HanimeVideoItem[] = [];
  if (Array.isArray(parsed)) {
    list = parsed;
  } else if (parsed && typeof parsed.hits === "string") {
    const hits = parseJsonSafe<HanimeVideoItem[]>(parsed.hits);
    if (Array.isArray(hits)) list = hits;
  } else if (parsed && Array.isArray(parsed.hits)) {
    list = parsed.hits;
  }

  return dedupeCxxxPosts(
    list.map((item) => toPost(item)).filter((x): x is Post => Boolean(x)),
  );
}

async function getLandingPosts(
  providerContext: ProviderContext,
  signal?: AbortSignal,
): Promise<Post[]> {
  try {
    const html = await cxxxGetHtml(providerContext, `${BASE_URL}/`, {
      signal,
      headers: { "User-Agent": CXXX_UA },
    });
    const match = /window\.__NUXT__=([\s\S]*?);<\/script>/.exec(html);
    if (!match?.[1]) return [];
    const json = parseJsonSafe<any>(match[1]);
    const landing = json?.state?.data?.landing;
    const videos: HanimeVideoItem[] = Array.isArray(landing?.hentai_videos)
      ? landing.hentai_videos
      : [];
    const byId = new Map<number, HanimeVideoItem>();
    for (const v of videos) {
      if (v?.id) byId.set(v.id, v);
    }
    const sections = Array.isArray(landing?.sections) ? landing.sections : [];
    const posts: Post[] = [];
    for (const section of sections) {
      const ids = Array.isArray(section?.hentai_video_ids)
        ? section.hentai_video_ids
        : [];
      for (const id of ids) {
        const item = byId.get(id);
        const post = item ? toPost(item) : null;
        if (post) posts.push(post);
      }
    }
    return dedupeCxxxPosts(posts);
  } catch {
    return [];
  }
}

export async function getPosts({
  filter,
  page = 1,
  signal,
  providerContext,
}: {
  filter: string;
  page: number;
  filters?: Record<string, unknown>;
  providerValue?: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  if (filter === "landing") {
    const landing = await getLandingPosts(providerContext, signal);
    if (landing.length > 0) return landing;
    return querySearchApi(providerContext, {
      searchText: "",
      orderBy: "created_at_unix",
      ordering: "desc",
      page,
      signal,
    });
  }

  const parts = String(filter || "search:created_at_unix:desc").split(":");
  const orderBy = parts[1] || "created_at_unix";
  const ordering = parts[2] || "desc";
  return querySearchApi(providerContext, {
    searchText: "",
    orderBy,
    ordering,
    page,
    signal,
  });
}

export async function getSearchPosts({
  searchQuery,
  page = 1,
  signal,
  providerContext,
}: {
  searchQuery: string;
  page: number;
  providerValue?: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  const q = String(searchQuery || "").trim();
  if (!q) return [];
  return querySearchApi(providerContext, {
    searchText: q,
    orderBy: "created_at_unix",
    ordering: "desc",
    page,
    signal,
  });
}
