import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Post, ProviderContext } from "../../providers/types";

export const BASE_URL = "https://jav.guru";

export function parseJavGuruCards($: any, selector: string): Post[] {
  const posts: Post[] = [];
  $(selector).each((_: number, elem: any) => {
    const card = $(elem);
    const a = card.find("div.imgg a, a").first();
    const link = absUrl(a.attr("href"), BASE_URL);
    if (!link || !/jav\.guru\/\d+\//i.test(link)) return;
    const img = a.find("img").first();
    const title = cleanText(
      img.attr("alt") || card.find("h2, h3, a").first().text(),
    );
    if (!title) return;
    const image = getImgSrc(img, BASE_URL);
    posts.push({
      title,
      link,
      image,
      aspectRatio: 16 / 9,
      type: "movie",
    });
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
    const cleanFilter = String(filter || "").replace(/^\/+|\/+$/g, "");
    const base = cleanFilter ? `${BASE_URL}/${cleanFilter}` : BASE_URL;
    const safePage = Number.isFinite(page) && page > 0 ? Math.floor(page) : 1;
    const url = safePage <= 1 ? `${base}/` : `${base}/page/${safePage}/`;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    const $ = providerContext.cheerio.load(html);
    return parseJavGuruCards($, "div.inside-article");
  } catch (err) {
    throwProviderError("JavGuru", "posts", err);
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
    const url =
      safePage <= 1
        ? `${BASE_URL}/?s=${q}`
        : `${BASE_URL}/page/${safePage}/?s=${q}`;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    const $ = providerContext.cheerio.load(html);
    return parseJavGuruCards($, "main.site-main div.row, div.inside-article");
  } catch (err) {
    throwProviderError("JavGuru", "search posts", err);
  }
};
