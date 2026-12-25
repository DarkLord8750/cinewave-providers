import { getBaseUrl } from "../getBaseUrl";
import { dedupePosts } from "../html";
import { DEFAULT_REQUEST_TIMEOUT_MS } from "../http";
import { throwProviderError } from "../providerErrors";
import { Post, ProviderContext } from "../types";

export const getPosts = async function ({
  filter,
  signal,
  providerContext,
}: {
  filter: string;
  page: number;
  providerValue: string;
  signal: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  const baseUrl = (await getBaseUrl("moviezwap")).replace(/\/+$/, "");
  const url = `${baseUrl}${filter}`;
  return posts({ baseUrl, url, signal, providerContext, operation: "posts" });
};

export const getSearchPosts = async function ({
  searchQuery,
  signal,
  providerContext,
}: {
  searchQuery: string;
  page: number;
  providerValue: string;
  signal: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  const baseUrl = (await getBaseUrl("moviezwap")).replace(/\/+$/, "");
  const url = `${baseUrl}/search.php?q=${encodeURIComponent(searchQuery)}`;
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
    $('a[href^="/movie/"]').each((_, el) => {
      const title = $(el).text().trim();
      const link = $(el).attr("href");
      if (title && link) {
        catalog.push({
          title,
          link,
          image: "",
        });
      }
    });
    return dedupePosts(catalog);
  } catch (err) {
    throwProviderError("MoviezWap", operation, err);
  }
}
