import { getBaseUrl } from "../getBaseUrl";
import { throwProviderError } from "../providerErrors";
import { Post, ProviderType } from "../types";

const DEFAULT_BASE_URL = "https://hdplay4u.net";

export async function resolveBaseUrl(): Promise<string> {
  try {
    const resolved = await getBaseUrl("hdplay4u");
    if (resolved && /^https?:\/\//i.test(resolved.trim())) {
      return resolved.trim().replace(/\/+$/, "");
    }
  } catch {
    // Fall back to default URL when remote urls.json does not yet list hdplay4u
  }
  return DEFAULT_BASE_URL;
}

function toAbsoluteUrl(value: string, baseUrl: string): string {
  const trimmed = String(value || "").trim();
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed, baseUrl);
    return /^https?:$/.test(parsed.protocol) ? parsed.href : "";
  } catch {
    return "";
  }
}

function parseYear(raw: unknown): number | undefined {
  const match = String(raw || "").match(/\b(19\d{2}|20\d{2})\b/);
  return match ? Number(match[1]) : undefined;
}

function parseImdbId(href: string): string | undefined {
  return href.match(/tt\d+/)?.[0];
}

function parseJsonBody(data: unknown): any {
  if (data && typeof data === "object") return data;
  if (typeof data !== "string") return null;
  const cleaned = data.replace(/^\uFEFF/, "").trim();
  if (!cleaned || cleaned.startsWith("<")) return null;
  try {
    return JSON.parse(cleaned);
  } catch {
    return null;
  }
}

function buildPageUrl(
  baseUrl: string,
  filter: string,
  page: number,
  filters?: Record<string, unknown>,
): string {
  const cleanFilter = (filter || "/").trim();
  const parsed = new URL(cleanFilter.startsWith("http") ? cleanFilter : `${baseUrl}${cleanFilter.startsWith("/") ? "" : "/"}${cleanFilter}`);
  if (filters) {
    const contentType = typeof filters.contentType === "string" ? filters.contentType.trim() : "";
    if (contentType === "movie" || contentType === "series") {
      parsed.searchParams.set("type", contentType);
    }
    const genre = typeof filters.genre === "string" ? filters.genre.trim() : "";
    if (genre) parsed.searchParams.set("genre", genre);
    const language = typeof filters.language === "string" ? filters.language.trim() : "";
    if (language) parsed.searchParams.set("lang", language);
  }
  if (page > 1) {
    parsed.searchParams.set("page", String(page));
  }
  return parsed.href;
}

function getLastPage(html: string): number | undefined {
  let maxPage = 0;
  for (const match of html.matchAll(/[?&]page=(\d+)\b/g)) {
    const num = Number(match[1]);
    if (Number.isInteger(num) && num > maxPage) {
      maxPage = num;
    }
  }
  return maxPage > 0 ? maxPage : undefined;
}

export const getPosts: ProviderType["GetHomePosts"] = async function ({
  filter,
  page,
  filters,
  signal,
  providerContext,
}) {
  const { axios, cheerio, commonHeaders } = providerContext;
  try {
    const baseUrl = await resolveBaseUrl();
    const currentPage = Math.max(1, Number(page) || 1);
    const url = buildPageUrl(baseUrl, filter, currentPage, filters);

    const response = await axios.get(url, {
      headers: {
        ...commonHeaders,
        Referer: `${baseUrl}/`,
      },
      timeout: 12000,
      signal,
    });

    const html = typeof response.data === "string" ? response.data : "";
    if (!html) return [];

    // Stop cleanly if the requested page exceeds the catalog's last page
    const lastPage = getLastPage(html);
    if (currentPage > 1 && lastPage !== undefined && currentPage > lastPage) {
      return [];
    }

    const $ = cheerio.load(html);
    const posts: Post[] = [];
    const seen = new Set<string>();

    $("article.poster-card").each((_, element) => {
      const card = $(element);
      const anchor = card.find("a.poster-link").first();
      const rawHref = anchor.attr("href") || "";
      const link = toAbsoluteUrl(rawHref, baseUrl);
      if (!link || seen.has(link)) return;

      const title =
        card.attr("data-title")?.trim() ||
        card.find(".poster-name").first().text().trim() ||
        anchor.attr("aria-label")?.trim() ||
        "";
      const img = card.find("img").first();
      const image = toAbsoluteUrl(
        img.attr("src") || img.attr("data-src") || "",
        baseUrl,
      );
      if (!title || !image) return;

      const imdb = parseImdbId(rawHref);
      const isSeries = /\/series\//i.test(rawHref);
      const quality = card.attr("data-quality")?.trim() || "";
      const year = parseYear(card.attr("data-year") || card.find(".poster-sub").text());

      seen.add(link);
      posts.push({
        id: imdb,
        title,
        link,
        image,
        type: isSeries ? "series" : "movie",
        ...(year ? { year } : {}),
        ...(quality ? { tag: quality.toUpperCase() } : {}),
        ...(imdb ? { ids: { imdb } } : {}),
      });
    });

    return posts;
  } catch (err) {
    throwProviderError("HDPlay4u", "posts", err);
  }
};

export const getSearchPosts: ProviderType["GetSearchPosts"] = async function ({
  searchQuery,
  page,
  signal,
  providerContext,
}) {
  const { axios, commonHeaders } = providerContext;
  try {
    const query = String(searchQuery || "").trim();
    if (!query) return [];

    const baseUrl = await resolveBaseUrl();
    const currentPage = Math.max(1, Number(page) || 1);
    const params = new URLSearchParams({
      q: query,
      per_page: "30",
      page: String(currentPage),
    });
    const url = `${baseUrl}/api/search.php?${params.toString()}`;

    const response = await axios.get(url, {
      headers: {
        "User-Agent": commonHeaders["User-Agent"],
        Accept: "application/json",
        Referer: `${baseUrl}/`,
      },
      timeout: 12000,
      signal,
    });

    const data = parseJsonBody(response.data);
    if (!data || data.ok !== true || !Array.isArray(data.items)) {
      return [];
    }

    const totalPages = Number(data.pages);
    if (currentPage > 1 && Number.isFinite(totalPages) && totalPages > 0 && currentPage > totalPages) {
      return [];
    }

    const posts: Post[] = [];
    const seen = new Set<string>();

    for (const item of data.items) {
      const imdb = typeof item?.imdb === "string" && /^tt\d+$/.test(item.imdb)
        ? item.imdb
        : typeof item?.key === "string" && /^tt\d+$/.test(item.key)
          ? item.key
          : undefined;
      const mediaType: "movie" | "series" =
        item?.media_type === "tv" || item?.media_type === "series"
          ? "series"
          : "movie";
      const rawWatch =
        item?.watch_url ||
        item?.watch ||
        (imdb ? `${mediaType === "series" ? "/series/" : "/watch/"}${imdb}` : "");
      const link = toAbsoluteUrl(rawWatch, baseUrl);
      const title = String(item?.title || "").trim();
      const image = toAbsoluteUrl(
        item?.poster_url || item?.poster || item?.backdrop || "",
        baseUrl,
      );

      if (!title || !link || !image || seen.has(link)) continue;
      seen.add(link);

      const year = parseYear(item?.year || item?.release_date);
      const ratingNum = Number(item?.vote);
      const tmdbNum = Number(item?.tmdb_id);
      const quality = String(item?.quality || "").trim();
      const genres = Array.isArray(item?.genre_names)
        ? item.genre_names.filter((g: unknown): g is string => typeof g === "string" && g.length > 0)
        : undefined;

      posts.push({
        id: imdb,
        title,
        link,
        image,
        type: mediaType,
        ...(year ? { year } : {}),
        ...(Number.isFinite(ratingNum) && ratingNum > 0 ? { rating: ratingNum } : {}),
        ...(item?.backdrop ? { background: toAbsoluteUrl(item.backdrop, baseUrl) } : {}),
        ...(item?.overview ? { description: String(item.overview).trim() } : {}),
        ...(genres && genres.length > 0 ? { genres } : {}),
        ...(quality ? { tag: quality.toUpperCase() } : {}),
        ...((imdb || (Number.isInteger(tmdbNum) && tmdbNum > 0))
          ? {
              ids: {
                ...(imdb ? { imdb } : {}),
                ...(Number.isInteger(tmdbNum) && tmdbNum > 0 ? { tmdb: tmdbNum } : {}),
              },
            }
          : {}),
      });
    }

    return posts;
  } catch (err) {
    throwProviderError("HDPlay4u", "search posts", err);
  }
};
