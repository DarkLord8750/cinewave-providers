import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Post, ProviderContext } from "../../providers/types";

export const BASE_URL = "https://www.javmost.ws";

function parseJavMostCards($: any): Post[] {
  const posts: Post[] = [];
  $("div#content-update div.card, div.card").each((_: number, elem: any) => {
    const card = $(elem);
    const linkA = card.find("center > a, div.card-block > a, a").first();
    const link = absUrl(linkA.attr("href"), BASE_URL);
    if (!link) return;
    const title = cleanText(
      card.find("h1.card-title, h4.card-title, a[alt]").first().text() ||
        linkA.attr("alt"),
    );
    if (!title) return;
    const image = getImgSrc(card.find("img").first(), BASE_URL);
    const yearMatch = /\b(19\d\d|20\d\d)\b/.exec(
      card.find("div.card-block p").text(),
    );
    const year = yearMatch ? parseInt(yearMatch[1], 10) : undefined;
    posts.push({
      title,
      link,
      image,
      aspectRatio: 16 / 9,
      type: "movie",
      ...(year ? { year } : {}),
    });
  });
  return dedupeCxxxPosts(posts);
}

export const getPosts = async ({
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
    const url = safePage <= 1 ? `${BASE_URL}/` : `${BASE_URL}/page/${safePage}/`;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    return parseJavMostCards(providerContext.cheerio.load(html));
  } catch (err) {
    throwProviderError("JavMost", "posts", err);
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
        ? `${BASE_URL}/search/${q}/`
        : `${BASE_URL}/search/${q}/page/${safePage}/`;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    return parseJavMostCards(providerContext.cheerio.load(html));
  } catch (err) {
    throwProviderError("JavMost", "search posts", err);
  }
};
