import { getBaseUrl } from "../getBaseUrl";
import { dedupePosts } from "../html";
import { DEFAULT_REQUEST_TIMEOUT_MS } from "../http";
import { throwProviderError } from "../providerErrors";
import { Post, ProviderContext } from "../types";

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
  const baseUrl = (await getBaseUrl("4khdhub")).replace(/\/+$/, "");
  const cleanFilter = (filter || "").replace(/\/+$/, "");
  const currentPage = Math.max(1, Number(page) || 1);
  const url = `${baseUrl}${cleanFilter}/page/${currentPage}`;
  return posts({ baseUrl, url, signal, providerContext, operation: "posts" });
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
  signal: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  const query = String(searchQuery || "").trim();
  if (!query) return [];
  const baseUrl = (await getBaseUrl("4khdhub")).replace(/\/+$/, "");
  const currentPage = Math.max(1, Number(page) || 1);
  const encoded = encodeURIComponent(query);
  const url =
    currentPage === 1
      ? `${baseUrl}/?s=${encoded}`
      : `${baseUrl}/page/${currentPage}?s=${encoded}`;
  return posts({ baseUrl, url, signal, providerContext, operation: "search posts" });
};

async function posts({
  baseUrl,
  url,
  signal,
  providerContext,
  operation,
}: {
  baseUrl: string;
  url: string;
  signal: AbortSignal;
  providerContext: ProviderContext;
  operation: string;
}): Promise<Post[]> {
  const { axios, cheerio, commonHeaders } = providerContext;
  try {
    const res = await axios.get(url, {
      headers: { ...commonHeaders, Referer: `${baseUrl}/` },
      timeout: DEFAULT_REQUEST_TIMEOUT_MS,
      signal,
    });
    const data = typeof res.data === "string" ? res.data : "";
    if (!data) return [];
    const $ = cheerio.load(data);
    const catalog: Post[] = [];
    $(".card-grid")
      .children()
      .each((_, element) => {
        const title = $(element).find(".movie-card-title").text().trim();
        const link = $(element).attr("href");
        const image = $(element).find("img").attr("src");
        if (title && link && image) {
          const postUrl = new URL(link, `${baseUrl}/`);
          catalog.push({
            title,
            link: `${postUrl.pathname}${postUrl.search}${postUrl.hash}`,
            image,
          });
        }
      });
    return dedupePosts(catalog);
  } catch (err) {
    throwProviderError("4KHDHub", operation, err);
  }
}
