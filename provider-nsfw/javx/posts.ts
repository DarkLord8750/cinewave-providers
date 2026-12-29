import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Post, ProviderContext } from "../../providers/types";

export const BASE_URL = "https://javx.org";

function parseJavxCards($: any): Post[] {
  const posts: Post[] = [];
  $("article").each((_: number, elem: any) => {
    const el = $(elem);
    const a = el.find("a[href*='/video/'], a").first();
    const link = absUrl(a.attr("href"), BASE_URL);
    if (!link) return;
    const title = cleanText(
      a.attr("title") || el.find("header span, h2, h3, a").first().text(),
    );
    if (!title) return;
    const image = getImgSrc(el.find("a img, img").first(), BASE_URL);
    posts.push({ title, link, image, aspectRatio: 16 / 9, type: "movie" });
  });
  return dedupeCxxxPosts(posts);
}

export const getPosts = async ({
  filter = "?filter=latest",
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
    let url: string;
    if (filter.startsWith("?")) {
      url =
        safePage <= 1
          ? `${BASE_URL}/${filter}`
          : `${BASE_URL}/page/${safePage}/${filter}`;
    } else {
      url =
        safePage <= 1
          ? `${BASE_URL}/${filter}/`
          : `${BASE_URL}/${filter}/page/${safePage}/`;
    }
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    return parseJavxCards(providerContext.cheerio.load(html));
  } catch (err) {
    throwProviderError("Javx", "posts", err);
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
    return parseJavxCards(providerContext.cheerio.load(html));
  } catch (err) {
    throwProviderError("Javx", "search posts", err);
  }
};
