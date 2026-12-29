import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Post, ProviderContext } from "../../providers/types";

const BASE_URL = "https://ukdevilz.com";

function parseCards($: any): Post[] {
  const posts: Post[] = [];
  $("#list_videos > div.item").each((_: number, el: any) => {
    const card = $(el);
    const title = cleanText(card.find("div.i_info > div.title").text());
    const href = absUrl(card.find("a").first().attr("href"), BASE_URL);
    const image = getImgSrc(card.find("a > div > img").first(), BASE_URL);
    if (!title || !href) return;
    posts.push({ title, link: href, image, aspectRatio: 16 / 9 });
  });
  return dedupeCxxxPosts(posts);
}

export const getPosts = async ({
  filter = "video/milf",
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
    const path = String(filter || "video/milf").replace(/^\/+/, "");
    const url = `${BASE_URL}/${path}?p=${page}`;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    return parseCards(providerContext.cheerio.load(html));
  } catch (err) {
    throwProviderError("UKDevilz", "posts", err);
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
    const url = `${BASE_URL}/video/${q}?p=${page}`;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    return parseCards(providerContext.cheerio.load(html));
  } catch (err) {
    throwProviderError("UKDevilz", "search posts", err);
  }
};
