import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Post, ProviderContext } from "../../providers/types";

export const BASE_URL = "https://xmoviesforyou.com";

function parseXmovies4uCards($: any): Post[] {
  const posts: Post[] = [];
  $("article.post").each((_: number, elem: any) => {
    const el = $(elem);
    const a = el.find("a").first();
    const link = absUrl(a.attr("href"), BASE_URL);
    const title = cleanText(a.attr("title") || el.find("h2, h3").first().text());
    if (!link || !title) return;
    const image = getImgSrc(el.find("a > img, img").first(), BASE_URL);
    posts.push({ title, link, image, aspectRatio: 16 / 9, type: "movie" });
  });
  return dedupeCxxxPosts(posts);
}

export const getPosts = async ({
  filter = "",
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
    const prefix = filter ? (filter.startsWith("/") ? filter : `/${filter}`) : "";
    const url = `${BASE_URL}${prefix}/page/${safePage}`;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    return parseXmovies4uCards(providerContext.cheerio.load(html));
  } catch (err) {
    throwProviderError("Xmovies4u", "posts", err);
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
    return parseXmovies4uCards(providerContext.cheerio.load(html));
  } catch (err) {
    throwProviderError("Xmovies4u", "search posts", err);
  }
};
