import { Post, ProviderContext } from "../types";
import { getBaseUrl } from "../getBaseUrl";
import { throwProviderError } from "../providerErrors";
import { DEFAULT_REQUEST_TIMEOUT_MS, getApiHeaders } from "../http";

export const getPosts = async function ({
  filter,
  page,
  signal,
  providerContext,
}: {
  filter: string;
  page: number;
  providerValue: string;
  signal: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  const baseUrl = await getBaseUrl("drive");
  const url = `${baseUrl + filter}page/${page}/`;
  return posts({ baseUrl, url, signal, providerContext });
};

export const getSearchPosts = async function ({
  searchQuery,
  page,
  signal,
  providerContext,
}: {
  searchQuery: string;
  page: number;
  providerValue: string;
  providerContext: ProviderContext;
  signal: AbortSignal;
}): Promise<Post[]> {
  const baseUrl = await getBaseUrl("drive");
  const url = buildSearchUrl(baseUrl, searchQuery, page);
  return searchPosts({
    url,
    baseUrl,
    signal,
    providerContext,
  });
};

async function posts({
  baseUrl,
  url,
  signal,
  providerContext,
}: {
  baseUrl: string;
  url: string;
  signal: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  try {
    const { axios, cheerio, commonHeaders } = providerContext;
    const res = await axios.get(url, {
      headers: { ...commonHeaders, Referer: baseUrl },
      timeout: DEFAULT_REQUEST_TIMEOUT_MS,
      signal,
    });
    const data = typeof res.data === "string" ? res.data : "";
    const $ = cheerio.load(data);
    const catalog: Post[] = [];
    $(".poster-card").map((i, element) => {
      const title = $(element).find(".poster-title").text();
      const link = $(element).parent().attr("href");
      const image = $(element).find(".poster-image img").attr("src");
      if (title && link && image) {
        catalog.push({
          title: title.replace("Download", "").trim(),
          link: toRelativePath(baseUrl, link),
          image: image,
        });
      }
    });
    return catalog;
  } catch (err) {
    throwProviderError("Drive", "posts", err);
  }
}

async function searchPosts({
  url,
  baseUrl,
  signal,
  providerContext,
}: {
  url: string;
  baseUrl: string;
  signal: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  try {
    const res = await providerContext.axios.get(url, {
      headers: getApiHeaders(providerContext, { Referer: baseUrl }),
      timeout: DEFAULT_REQUEST_TIMEOUT_MS,
      signal,
    });

    const data = (res.data || {}) as {
      hits?: Array<{
        document?: {
          permalink?: string;
          post_thumbnail?: string;
          post_title?: string;
        };
      }>;
    };

    return (
      data.hits
        ?.map((hit) => {
          const document = hit.document;
          const title = document?.post_title?.trim();
          const link = document?.permalink
            ? toRelativePath(baseUrl, document.permalink)
            : "";
          const image = document?.post_thumbnail
            ? normalizeUrl(baseUrl, document.post_thumbnail)
            : "";

          if (!title || !link || !image) {
            return null;
          }

          return {
            title,
            link,
            image,
          };
        })
        .filter((post): post is Post => post !== null) ?? []
    );
  } catch (err) {
    throwProviderError("Drive", "search posts", err);
  }
}

function buildSearchUrl(
  baseUrl: string,
  searchQuery: string,
  page: number,
): string {
  const separator = baseUrl.includes("?") ? "&" : "?";
  return `${trimTrailingSlash(baseUrl)}/search.php${separator}q=${encodeURIComponent(
    searchQuery,
  )}&page=${page}`;
}

function normalizeUrl(baseUrl: string, value: string): string {
  if (!value) {
    return "";
  }

  if (/^https?:\/\//i.test(value)) {
    return value;
  }

  if (value.startsWith("//")) {
    return `https:${value}`;
  }

  if (value.startsWith("/")) {
    return `${trimTrailingSlash(baseUrl)}${value}`;
  }

  return `${trimTrailingSlash(baseUrl)}/${trimLeadingSlash(value)}`;
}

function toRelativePath(baseUrl: string, value: string): string {
  const absoluteUrl = normalizeUrl(baseUrl, value);
  const postUrl = new URL(absoluteUrl);

  return `${postUrl.pathname}${postUrl.search}${postUrl.hash}`;
}

function trimTrailingSlash(value: string): string {
  return value.replace(/\/+$/, "");
}

function trimLeadingSlash(value: string): string {
  return value.replace(/^\/+/, "");
}
