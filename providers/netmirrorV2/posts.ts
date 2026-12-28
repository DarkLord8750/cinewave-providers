import { dedupePosts } from "../html";
import { Post, ProviderContext } from "../types";
import {
  OTT_LABELS,
  NewTvMainData,
  NewTvOtt,
  NewTvPage,
  NewTvTray,
  fetchNewTvCardMeta,
  fetchNewTvJson,
  getCardPosterUrl,
  getNewTvMain,
  isNewTvOtt,
  makeMetaLink,
  mapWithConcurrency,
  resolveTemplateUrl,
  seedCardTitle,
} from "./newtv";

const ALL_OTTS: NewTvOtt[] = ["nf", "pv", "hs"];
const TRAYS_PER_PAGE = 2;
const CARD_FETCH_CONCURRENCY = 8;

function orderTraysTopFirst(trays: NewTvTray[]): NewTvTray[] {
  const top: NewTvTray[] = [];
  const rest: NewTvTray[] = [];
  for (const tray of trays) {
    if (/top\s*10/i.test(tray.cate)) top.push(tray);
    else rest.push(tray);
  }
  return [...top, ...rest];
}

async function resolveIdsToPosts(
  ott: NewTvOtt,
  ids: string[],
  main: NewTvMainData | null,
  providerContext: ProviderContext,
  signal?: AbortSignal,
): Promise<Post[]> {
  const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
  const resolved = await mapWithConcurrency(
    uniqueIds,
    CARD_FETCH_CONCURRENCY,
    (id) => fetchNewTvCardMeta(ott, id, providerContext, signal),
  );

  const posts: Post[] = [];
  for (const meta of resolved) {
    if (!meta || !meta.title) continue;
    const image = getCardPosterUrl(ott, meta.id, main);
    if (!image) continue;
    posts.push({
      id: `${ott}:${meta.id}`,
      title: meta.title,
      link: makeMetaLink(ott, meta.id),
      image,
      type: meta.type,
      ...(ott === "pv" ? { aspectRatio: 16 / 9 } : {}),
      ...(meta.year ? { year: meta.year } : {}),
      ...(meta.description ? { description: meta.description } : {}),
    });
  }
  return dedupePosts(posts);
}

async function searchAllOtts(
  query: string,
  providerContext: ProviderContext,
  signal?: AbortSignal,
): Promise<Post[]> {
  const clean = String(query || "").trim();
  if (!clean) return [];

  const buckets = await Promise.all(
    ALL_OTTS.map(async (ott) => {
      try {
        const data = await fetchNewTvJson(
          "search.php",
          ott,
          { s: clean },
          providerContext,
          signal,
        );
        const list = Array.isArray(data?.searchResult) ? data.searchResult : [];
        const searchImgCdn = typeof data?.imgcdn === "string" ? data.imgcdn : "";
        const posts: Post[] = [];
        for (const item of list) {
          const id = item?.id ? String(item.id).trim() : "";
          const title = item?.t ? String(item.t).trim() : "";
          if (!id || !title || /^https?:\/\//i.test(title)) continue;
          seedCardTitle(ott, id, title);
          const image =
            ott === "nf"
              ? getCardPosterUrl(ott, id, null)
              : searchImgCdn
                ? resolveTemplateUrl(searchImgCdn, id, getCardPosterUrl(ott, id, null))
                : getCardPosterUrl(ott, id, null);
          if (!image) continue;
          posts.push({
            id: `${ott}:${id}`,
            title,
            link: makeMetaLink(ott, id),
            image,
            cornerTag: OTT_LABELS[ott].replace("Disney+ ", ""),
            ...(ott === "pv" ? { aspectRatio: 16 / 9 } : {}),
          });
        }
        return posts;
      } catch {
        return [] as Post[];
      }
    }),
  );

  // Interleave results across Netflix, Prime Video, and Hotstar for variety.
  const merged: Post[] = [];
  const maxLen = Math.max(0, ...buckets.map((b) => b.length));
  for (let i = 0; i < maxLen; i++) {
    for (const bucket of buckets) {
      if (i < bucket.length) merged.push(bucket[i]);
    }
  }
  return dedupePosts(merged);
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
    const cleanFilter = String(filter || "nmv2:nf:all").trim();
    const safePage = Math.max(1, Number(page) || 1);

    if (cleanFilter.startsWith("nmv2:search:")) {
      if (safePage > 1) return [];
      const term = cleanFilter.slice("nmv2:search:".length).trim();
      return searchAllOtts(term, providerContext, signal);
    }

    const parts = cleanFilter.split(":");
    const ottRaw = parts[0] === "nmv2" ? parts[1] : "nf";
    const ott: NewTvOtt = isNewTvOtt(ottRaw) ? ottRaw : "nf";
    const rawPage = parts[2] || "all";
    const tvPage: NewTvPage =
      rawPage === "movie" || rawPage === "show" ? rawPage : "all";

    const main = await getNewTvMain(ott, tvPage, providerContext, signal);
    if (!main || main.trays.length === 0) return [];

    // Matched category rows (e.g. nmv2:nf:all:match:top 10 movies)
    if (parts[3] === "match" && parts[4]) {
      const pattern = parts.slice(4).join(":").trim();
      const keywords = pattern
        .split("|")
        .map((k) => k.trim().toLowerCase())
        .filter(Boolean);
      const matchedTrays = main.trays.filter((tray) => {
        const cateLower = tray.cate.toLowerCase();
        return keywords.some((kw) => cateLower.includes(kw));
      });
      if (matchedTrays.length === 0) return [];

      const start = (safePage - 1) * TRAYS_PER_PAGE;
      if (start >= matchedTrays.length) return [];
      const pageIds = matchedTrays
        .slice(start, start + TRAYS_PER_PAGE)
        .flatMap((t) => t.ids);
      return resolveIdsToPosts(ott, pageIds, main, providerContext, signal);
    }

    // Full multi-tray pagination (~35-40 unique items per page)
    const orderedTrays =
      tvPage === "all" ? orderTraysTopFirst(main.trays) : main.trays;
    const start = (safePage - 1) * TRAYS_PER_PAGE;
    if (start >= orderedTrays.length) return [];

    const pageIds = orderedTrays
      .slice(start, start + TRAYS_PER_PAGE)
      .flatMap((t) => t.ids);
    return resolveIdsToPosts(ott, pageIds, main, providerContext, signal);
  } catch (err) {
    console.error("NetmirrorV2 getPosts error:", (err as any)?.message || err);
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
    if (page > 1) return [];
    return searchAllOtts(searchQuery, providerContext, signal);
  } catch (err) {
    console.error(
      "NetmirrorV2 getSearchPosts error:",
      (err as any)?.message || err,
    );
    return [];
  }
};
