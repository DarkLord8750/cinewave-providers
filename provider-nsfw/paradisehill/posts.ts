import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Post, ProviderContext } from "../../providers/types";

const BASE_URL = "https://en.paradisehill.cc";

function parseCards($: any): Post[] {
  const posts: Post[] = [];
  $("div.content div.item").each((_: number, el: any) => {
    const item = $(el);
    const title = cleanText(item.find("span[itemprop=name]").text());
    const href = absUrl(item.find("a").first().attr("href"), BASE_URL);
    const image = getImgSrc(item.find("img").first(), BASE_URL);
    if (!title || !href) return;
    posts.push({ title, link: href, image });
  });
  return dedupeCxxxPosts(posts);
}

export const getPosts = async ({
  filter = "/all/?sort=created_at&page=",
  page = 1,
  signal,
  providerContext,
}: {
  filter?: string;
  page?: number;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> => {
  try {
    const url = `${BASE_URL}${filter}${page}`;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    return parseCards(providerContext.cheerio.load(html));
  } catch (err) {
    throwProviderError("Paradisehill", "posts", err);
  }
};

export const getSearchPosts = async ({
  searchQuery,
  page = 1,
  signal,
  providerContext,
}: {
  searchQuery: string;
  page?: number;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> => {
  try {
    const q = encodeURIComponent(String(searchQuery || "").trim());
    if (!q) return [];
    const url = `${BASE_URL}/search/?pattern=${q}&what=1&page=${page}`;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    return parseCards(providerContext.cheerio.load(html));
  } catch (err) {
    throwProviderError("Paradisehill", "search posts", err);
  }
};
