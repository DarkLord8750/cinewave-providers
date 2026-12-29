import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Post, ProviderContext } from "../../providers/types";

const BASE_URL = "https://tube.perverzija.com";

function parseCards($: any): Post[] {
  const posts: Post[] = [];
  $("div.row div div.post").each((_: number, el: any) => {
    const card = $(el);
    const title = cleanText(card.find("div.item-head a").first().text());
    const href = absUrl(card.find("div.item-head a").first().attr("href"), BASE_URL);
    const image = getImgSrc(card.find("div.item-thumbnail img").first(), BASE_URL);
    if (!title || !href) return;
    posts.push({ title, link: href, image, aspectRatio: 16 / 9 });
  });
  return dedupeCxxxPosts(posts);
}

export const getPosts = async ({
  filter = "/page/%d/",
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
    const path = String(filter || "/page/%d/").replace("%d", String(page));
    const url = absUrl(path, BASE_URL);
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    return parseCards(providerContext.cheerio.load(html));
  } catch (err) {
    throwProviderError("Perverzija", "posts", err);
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
    const query = String(searchQuery || "").trim();
    if (!query) return [];
    const url = query.includes(" ")
      ? `${BASE_URL}/page/${page}/?s=${encodeURIComponent(query).replace(/%20/g, "+")}&orderby=date`
      : `${BASE_URL}/tag/${encodeURIComponent(query)}/page/${page}/`;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    return parseCards(providerContext.cheerio.load(html));
  } catch (err) {
    throwProviderError("Perverzija", "search posts", err);
  }
};
