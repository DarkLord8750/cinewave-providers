import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Post, ProviderContext } from "../../providers/types";

export const BASE_URL = "https://xtapes.to";

function parseXtapesCards($: any): Post[] {
  const posts: Post[] = [];
  $("ul.listing-videos li").each((_: number, elem: any) => {
    const el = $(elem);
    const img = el.find("img").first();
    const title = cleanText(img.attr("title") || el.find("a").attr("title"));
    const link = absUrl(el.find("a").first().attr("href"), BASE_URL);
    if (!title || !link) return;
    const image = getImgSrc(img, BASE_URL);
    posts.push({ title, link, image, aspectRatio: 16 / 9, type: "movie" });
  });
  return dedupeCxxxPosts(posts);
}

export const getPosts = async ({
  filter = "porn-movies-hd",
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
    const safePage = Number.isFinite(page) && page > 0 ? Math.floor(page) : 1;
    const clean = filter.replace(/^\/+|\/+$/g, "");
    const url = `${BASE_URL}/${clean}/page/${safePage}/`;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    return parseXtapesCards(providerContext.cheerio.load(html));
  } catch (err) {
    throwProviderError("Xtapes", "posts", err);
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
    const q = String(searchQuery || "").trim().replace(/\s+/g, "+");
    if (!q) return [];
    const safePage = Number.isFinite(page) && page > 0 ? Math.floor(page) : 1;
    const url = `${BASE_URL}/page/${safePage}/?s=${q}`;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    return parseXtapesCards(providerContext.cheerio.load(html));
  } catch (err) {
    throwProviderError("Xtapes", "search posts", err);
  }
};
