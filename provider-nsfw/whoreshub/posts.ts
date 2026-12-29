import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Post, ProviderContext } from "../../providers/types";

export const BASE_URL = "https://www.whoreshub.com";

function parseWhoreshubCards($: any): Post[] {
  const posts: Post[] = [];
  $("div.block-thumbs a.item").each((_: number, elem: any) => {
    const a = $(elem);
    const title = cleanText(a.attr("title"));
    const link = absUrl(a.attr("href"), BASE_URL);
    if (!title || !link || !link.includes("/videos/")) return;
    const image = getImgSrc(a.find("img").first(), BASE_URL);
    posts.push({ title, link, image, aspectRatio: 16 / 9, type: "movie" });
  });
  return dedupeCxxxPosts(posts);
}

export const getPosts = async ({
  filter = "/latest-updates",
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
    const url = `${BASE_URL}${path}/${safePage}/`;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    return parseWhoreshubCards(providerContext.cheerio.load(html));
  } catch (err) {
    throwProviderError("Whoreshub", "posts", err);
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
    const url =
      safePage <= 1
        ? `${BASE_URL}/search/${encodeURIComponent(q)}/`
        : `${BASE_URL}/search/${encodeURIComponent(q)}/${safePage}/`;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    return parseWhoreshubCards(providerContext.cheerio.load(html));
  } catch (err) {
    throwProviderError("Whoreshub", "search posts", err);
  }
};
