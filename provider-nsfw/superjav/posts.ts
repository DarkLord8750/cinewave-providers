import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Post, ProviderContext } from "../../providers/types";

export const BASE_URL = "https://supjav.com";

function parseSuperJavCards($: any): Post[] {
  const posts: Post[] = [];
  $("div.post").each((_: number, elem: any) => {
    const el = $(elem);
    const a = el.find("a[href*='supjav'], a").first();
    const link = absUrl(a.attr("href"), BASE_URL);
    if (!link) return;
    const title = cleanText(
      a.attr("title") || el.find("h2, h3, a").first().text(),
    );
    if (!title) return;
    const image = getImgSrc(el.find("img").first(), BASE_URL);
    posts.push({ title, link, image, aspectRatio: 16 / 9, type: "movie" });
  });
  return dedupeCxxxPosts(posts);
}

export const getPosts = async ({
  filter = "category/censored-jav",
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
    const url =
      safePage <= 1
        ? `${BASE_URL}/${clean}/`
        : `${BASE_URL}/${clean}/page/${safePage}/`;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    return parseSuperJavCards(providerContext.cheerio.load(html));
  } catch (err) {
    throwProviderError("SuperJav", "posts", err);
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
    return parseSuperJavCards(providerContext.cheerio.load(html));
  } catch (err) {
    throwProviderError("SuperJav", "search posts", err);
  }
};
