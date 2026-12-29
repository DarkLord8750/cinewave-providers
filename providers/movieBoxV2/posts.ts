import { dedupePosts, parseYear } from "../html";
import { Post, ProviderContext } from "../types";
import { MBV2_API_BASE, mbv2Get, mbv2Post } from "./api";

const OPERATING_CACHE_TTL_MS = 5 * 60 * 1000;
const operatingCache = new Map<string, { items: any[]; savedAt: number }>();

function mapSubjectToPost(item: any): Post | null {
  if (!item || typeof item !== "object") return null;
  const subjectId = String(item.subjectId || "").trim();
  const title = String(item.title || "").trim();
  const image = String(
    item.cover?.url || item.stills?.url || item.preVideoCover?.url || "",
  ).trim();
  if (!subjectId || !title || !image) return null;

  const isSeries = Number(item.subjectType) === 2;
  const year = parseYear(item.releaseDate);
  const ratingNum = Number(item.imdbRatingValue);
  const genres =
    typeof item.genre === "string"
      ? item.genre
          .split(",")
          .map((g: string) => g.trim())
          .filter(Boolean)
      : undefined;

  return {
    id: subjectId,
    title,
    link: `mbv2|${subjectId}`,
    image,
    type: isSeries ? "series" : "movie",
    ...(year ? { year } : {}),
    ...(Number.isFinite(ratingNum) && ratingNum > 0 ? { rating: ratingNum } : {}),
    ...(typeof item.description === "string" && item.description.trim()
      ? { description: item.description.trim() }
      : {}),
    ...(genres && genres.length > 0 ? { genres } : {}),
  };
}

function extractCategoryFromDeepLink(deepLink: string): string {
  const m = /[?&](?:categoryType|category)=(\d+)/i.exec(String(deepLink || ""));
  return m ? m[1] : "";
}

function extractSectionSubjects(section: any): any[] {
  if (!section || typeof section !== "object") return [];
  const type = String(section.type || "").toUpperCase();
  if (type === "BANNER") {
    const banners = Array.isArray(section.banner?.banners)
      ? section.banner.banners
      : [];
    return banners.map((b: any) => b?.subject).filter(Boolean);
  }
  if (type === "CUSTOM") {
    const items = Array.isArray(section.customData?.items)
      ? section.customData.items
      : [];
    return items.map((c: any) => c?.subject).filter(Boolean);
  }
  return Array.isArray(section.subjects) ? section.subjects : [];
}

async function fetchTabOperatingItems(
  providerContext: ProviderContext,
  tabId: string,
  signal?: AbortSignal,
): Promise<any[]> {
  const now = Date.now();
  const cached = operatingCache.get(tabId);
  if (cached && now - cached.savedAt < OPERATING_CACHE_TTL_MS) {
    return cached.items;
  }
  const url = `${MBV2_API_BASE}/wefeed-mobile-bff/tab-operating?page=1&tabId=${encodeURIComponent(tabId)}&version=`;
  const data = await mbv2Get(providerContext, url, { signal, playMode: true });
  const items = Array.isArray(data?.items) ? data.items : [];
  if (items.length > 0) {
    operatingCache.set(tabId, { items, savedAt: now });
  }
  return items;
}

async function fetchRankingList(
  providerContext: ProviderContext,
  categoryType: string,
  page: number,
  signal?: AbortSignal,
): Promise<Post[]> {
  const url = `${MBV2_API_BASE}/wefeed-mobile-bff/tab/ranking-list?tabId=0&categoryType=${encodeURIComponent(categoryType)}&page=${page}&perPage=15`;
  const data = await mbv2Get(providerContext, url, { signal });
  const subjects = Array.isArray(data?.subjects)
    ? data.subjects
    : Array.isArray(data?.items)
      ? data.items
      : [];
  return dedupePosts(
    subjects
      .map(mapSubjectToPost)
      .filter((p: Post | null): p is Post => p !== null),
  );
}

function parseListFilter(filter: string): {
  channelId: string;
  options: Record<string, string>;
} {
  const [mainPart, ...rest] = String(filter || "").split(";");
  const mainSegments = mainPart.split("|");
  const channelId = (mainSegments[1] || mainSegments[0] || "1").trim();
  const options: Record<string, string> = {};
  for (const seg of rest) {
    const eq = seg.indexOf("=");
    if (eq <= 0) continue;
    const k = seg.slice(0, eq).trim();
    const v = seg.slice(eq + 1).trim();
    if (k && v) options[k] = v;
  }
  return { channelId, options };
}

export const getPosts = async function ({
  filter,
  page,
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
  try {
    const cleanFilter = String(filter || "4516404531735022304").trim();
    const safePage = Math.max(1, Number(page) || 1);

    // Regional operating tab row: op|<tabId>|<opId>[|<fallbackCategoryType>]
    if (cleanFilter.startsWith("op|")) {
      const [, rawTabId = "0", opId = "", fallbackCat = ""] =
        cleanFilter.split("|");
      const tabId = rawTabId.trim() || "0";

      if (safePage > 1) {
        let categoryType = fallbackCat.trim();
        if (!categoryType) {
          const items = await fetchTabOperatingItems(
            providerContext,
            tabId,
            signal,
          );
          const sec = items.find((s: any) => String(s?.opId || "") === opId);
          categoryType = extractCategoryFromDeepLink(sec?.deepLink || "");
        }
        return categoryType
          ? fetchRankingList(providerContext, categoryType, safePage, signal)
          : [];
      }

      const items = await fetchTabOperatingItems(providerContext, tabId, signal);
      const section = items.find((s: any) => String(s?.opId || "") === opId);
      if (section) {
        const posts = dedupePosts(
          extractSectionSubjects(section)
            .map(mapSubjectToPost)
            .filter((p: Post | null): p is Post => p !== null),
        );
        if (posts.length > 0) return posts;
      }
      if (fallbackCat.trim()) {
        return fetchRankingList(
          providerContext,
          fallbackCat.trim(),
          safePage,
          signal,
        );
      }
      return [];
    }

    // Merged operating tab view: tab|<tabId>
    if (cleanFilter.startsWith("tab|")) {
      if (safePage > 1) return [];
      const tabId = cleanFilter.slice(4).trim() || "0";
      const items = await fetchTabOperatingItems(providerContext, tabId, signal);
      const flat: any[] = [];
      for (const sec of items) {
        flat.push(...extractSectionSubjects(sec));
      }
      return dedupePosts(
        flat
          .map(mapSubjectToPost)
          .filter((p: Post | null): p is Post => p !== null),
      );
    }

    // Explicit ranking-list: rank|<categoryType>
    if (cleanFilter.startsWith("rank|")) {
      const cat = cleanFilter.slice(5).trim();
      return cat ? fetchRankingList(providerContext, cat, safePage, signal) : [];
    }

    if (cleanFilter.includes("|")) {
      const { channelId, options } = parseListFilter(cleanFilter);
      const data = await mbv2Post(
        providerContext,
        `${MBV2_API_BASE}/wefeed-mobile-bff/subject-api/list`,
        {
          page: safePage,
          perPage: 15,
          channelId,
          classify: options.classify || "All",
          country: options.country || "All",
          year: options.year || "All",
          genre: options.genre || "All",
          sort: options.sort || "ForYou",
        },
        signal,
      );
      const items = Array.isArray(data?.items) ? data.items : [];
      return dedupePosts(
        items
          .map(mapSubjectToPost)
          .filter((p: Post | null): p is Post => p !== null),
      );
    }

    return fetchRankingList(providerContext, cleanFilter, safePage, signal);
  } catch (err) {
    console.error("MovieBoxV2 getPosts error:", (err as any)?.message || err);
    return [];
  }
};

export const getSearchPosts = async function ({
  searchQuery,
  page,
  signal,
  providerContext,
}: {
  searchQuery: string;
  page: number;
  providerValue?: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  try {
    const keyword = String(searchQuery || "").trim();
    if (!keyword) return [];
    const safePage = Math.max(1, Number(page) || 1);
    const data = await mbv2Post(
      providerContext,
      `${MBV2_API_BASE}/wefeed-mobile-bff/subject-api/search/v2`,
      { page: safePage, perPage: 20, keyword },
      signal,
    );
    const groups = Array.isArray(data?.results) ? data.results : [];
    const flat: any[] = [];
    for (const group of groups) {
      if (Array.isArray(group?.subjects)) {
        flat.push(...group.subjects);
      } else if (group?.subjectId) {
        flat.push(group);
      }
    }
    if (flat.length === 0 && Array.isArray(data?.items)) {
      flat.push(...data.items);
    }
    return dedupePosts(
      flat
        .map(mapSubjectToPost)
        .filter((p: Post | null): p is Post => p !== null),
    );
  } catch (err) {
    console.error(
      "MovieBoxV2 getSearchPosts error:",
      (err as any)?.message || err,
    );
    return [];
  }
};
