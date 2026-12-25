import { getApiHeaders, DEFAULT_REQUEST_TIMEOUT_MS } from "../http";
import { dedupePosts, parseYear } from "../html";
import { Post, ProviderContext } from "../types";

const POSTERS_PLUS_OPTIONS =
  "shape=landscape&pc=stremio_tv_nuvio&tg=medium&bp=top_left&_is=1.05&_soo10=1&fti=1&mw=lb:.5,im:.5&tw=tk:.5,im:.5&amw=mal:.5,al:.5&atw=mal:.5,al:.5&fbs=photoreal&slr=1.20&shr=0.135&bdm=7&bms=5";

const CINEMETA_PAGE_SIZE = 50;

function mapCinemetaMetaToPost(
  result: any,
  providerValue: string,
  useLandscapePoster: boolean,
): Post | null {
  const id = result?.imdb_id || result?.id;
  const title = result?.name || "";
  if (!id || !title) return null;

  const type: "movie" | "series" = result?.type === "series" ? "series" : "movie";
  const isImdb = typeof id === "string" && /^tt\d+$/.test(id);
  const year = parseYear(result?.year || result?.releaseInfo);
  const ratingNum = Number(result?.imdbRating);
  const genres = Array.isArray(result?.genres)
    ? result.genres.filter((g: unknown): g is string => typeof g === "string" && g.length > 0)
    : undefined;

  const image =
    useLandscapePoster && providerValue === "autoEmbed" && isImdb
      ? `https://postersplus.slokker.cc/poster?imdb_id=${id}&stremio_id=${id}&type=${type}&${POSTERS_PLUS_OPTIONS}`
      : result?.poster || result?.background || "";
  if (!image) return null;

  return {
    id: String(id),
    title,
    link: `https://v3-cinemeta.strem.io/meta/${type}/${id}.json`,
    image,
    type,
    ...(useLandscapePoster && providerValue === "autoEmbed" && isImdb ? { aspectRatio: 16 / 9 } : {}),
    ...(year ? { year } : {}),
    ...(Number.isFinite(ratingNum) && ratingNum > 0 ? { rating: ratingNum } : {}),
    ...(typeof result?.background === "string" && result.background ? { background: result.background } : {}),
    ...(typeof result?.logo === "string" && result.logo ? { logo: result.logo } : {}),
    ...(typeof result?.description === "string" && result.description ? { description: result.description } : {}),
    ...(genres && genres.length > 0 ? { genres } : {}),
    ...(isImdb ? { ids: { imdb: id } } : {}),
  };
}

function buildCinemetaCatalogUrl(
  filter: string,
  page: number,
  filters?: Record<string, unknown>,
): string {
  const cleanFilter = (filter || "/top/catalog/movie/top.json").replace(/\.json$/i, "");
  const extras: string[] = [];

  const genre = typeof filters?.genre === "string" ? filters.genre.trim() : "";
  if (genre && !/genre=/i.test(cleanFilter)) {
    extras.push(`genre=${encodeURIComponent(genre)}`);
  }

  const skip = (Math.max(1, Number(page) || 1) - 1) * CINEMETA_PAGE_SIZE;
  if (skip > 0 && !/skip=/i.test(cleanFilter)) {
    extras.push(`skip=${skip}`);
  }

  if (extras.length === 0) {
    return `https://cinemeta-catalogs.strem.io${cleanFilter}.json`;
  }
  const hasExtraSegment = /\/(?:genre|skip|search)=/i.test(cleanFilter);
  const sep = hasExtraSegment ? "&" : "/";
  return `https://cinemeta-catalogs.strem.io${cleanFilter}${sep}${extras.join("&")}.json`;
}

export const getPosts = async function ({
  filter,
  page,
  filters,
  providerValue,
  signal,
  providerContext,
}: {
  filter: string;
  page: number;
  filters?: Record<string, unknown>;
  providerValue: string;
  signal: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  try {
    const url = buildCinemetaCatalogUrl(filter, page, filters);
    const res = await providerContext.axios.get(url, {
      headers: getApiHeaders(providerContext),
      timeout: DEFAULT_REQUEST_TIMEOUT_MS,
      signal,
    });
    const metas = Array.isArray(res.data?.metas) ? res.data.metas : [];
    const posts = metas
      .map((item: any) => mapCinemetaMetaToPost(item, providerValue, true))
      .filter((p: Post | null): p is Post => p !== null);
    return dedupePosts(posts);
  } catch (err) {
    console.error("AutoEmbed getPosts error:", (err as any)?.message || err);
    return [];
  }
};

export const getSearchPosts = async function ({
  searchQuery,
  page,
  providerValue,
  signal,
  providerContext,
}: {
  searchQuery: string;
  page: number;
  providerValue: string;
  signal: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  try {
    const query = String(searchQuery || "").trim();
    if (!query || page > 1) {
      return [];
    }
    const encoded = encodeURIComponent(query);
    const headers = getApiHeaders(providerContext);
    const [seriesRes, movieRes] = await Promise.all([
      providerContext.axios.get(
        `https://v3-cinemeta.strem.io/catalog/series/top/search=${encoded}.json`,
        { headers, timeout: DEFAULT_REQUEST_TIMEOUT_MS, signal },
      ),
      providerContext.axios.get(
        `https://v3-cinemeta.strem.io/catalog/movie/top/search=${encoded}.json`,
        { headers, timeout: DEFAULT_REQUEST_TIMEOUT_MS, signal },
      ),
    ]);

    const combined = [
      ...(Array.isArray(seriesRes.data?.metas) ? seriesRes.data.metas : []),
      ...(Array.isArray(movieRes.data?.metas) ? movieRes.data.metas : []),
    ];
    const posts = combined
      .map((item: any) => mapCinemetaMetaToPost(item, providerValue, false))
      .filter((p: Post | null): p is Post => p !== null);
    return dedupePosts(posts);
  } catch (err) {
    console.error("AutoEmbed getSearchPosts error:", (err as any)?.message || err);
    return [];
  }
};
