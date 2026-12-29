import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Post, ProviderContext } from "../../providers/types";

export const BASE_URL = "https://sextb.net";

function parseSextbCards($: any): Post[] {
  const posts: Post[] = [];
  $(".tray-item").each((_: number, elem: any) => {
    const el = $(elem);
    const a = el.find("a").first();
    const link = absUrl(a.attr("href"), BASE_URL);
    const title = cleanText(el.find(".tray-item-title").first().text());
    if (!link || !title) return;
    const image = getImgSrc(el.find(".tray-item-thumbnail, img").first(), BASE_URL);
    posts.push({ title, link, image, type: "movie" });
  });
  return dedupeCxxxPosts(posts);
}

export const getPosts = async ({
  filter = "/amateur",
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
    const path = filter.startsWith("/") ? filter : `/${filter}`;
    const url = `${BASE_URL}${path}/pg-${safePage}`;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    return parseSextbCards(providerContext.cheerio.load(html));
  } catch (err) {
    throwProviderError("Sextb", "posts", err);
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
    const q = String(searchQuery || "").trim().replace(/\s+/g, "-");
    if (!q) return [];
    const safePage = Number.isFinite(page) && page > 0 ? Math.floor(page) : 1;
    const url = `${BASE_URL}/search/${encodeURIComponent(q)}/pg-${safePage}`;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    return parseSextbCards(providerContext.cheerio.load(html));
  } catch (err) {
    throwProviderError("Sextb", "search posts", err);
  }
};
