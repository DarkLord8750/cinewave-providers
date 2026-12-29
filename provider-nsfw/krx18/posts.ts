import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Post, ProviderContext } from "../../providers/types";

export const BASE_URL = "https://krx18.com";

function parseKrx18Cards($: any, selector: string): Post[] {
  const posts: Post[] = [];
  $(selector).each((_: number, elem: any) => {
    const el = $(elem);
    const a = el.find("h3 a, a").first();
    const link = absUrl(a.attr("href"), BASE_URL);
    const title = cleanText(
      el.find("h3").first().text() || a.attr("title") || el.find("img").attr("alt"),
    );
    if (!link || !title) return;
    const image = getImgSrc(el.find("img").first(), BASE_URL);
    posts.push({ title, link, image, type: "movie" });
  });
  return dedupeCxxxPosts(posts);
}

export const getPosts = async ({
  filter = "movies",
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
    const url = `${BASE_URL}/${filter.replace(/^\/+|\/+$/g, "")}/?page/${safePage}`;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    return parseKrx18Cards(
      providerContext.cheerio.load(html),
      "#archive-content article, div.items.normal article",
    );
  } catch (err) {
    throwProviderError("KRX18", "posts", err);
  }
};

export const getSearchPosts = async ({
  searchQuery,
  signal,
  providerContext,
}: {
  searchQuery: string;
  page?: number;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> => {
  try {
    const q = String(searchQuery || "").trim();
    if (!q) return [];
    const url = `${BASE_URL}/search/videos?search_query=${encodeURIComponent(q)}`;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    return parseKrx18Cards(
      providerContext.cheerio.load(html),
      "div.card.border-0, #archive-content article, div.items.normal article",
    );
  } catch (err) {
    throwProviderError("KRX18", "search posts", err);
  }
};
