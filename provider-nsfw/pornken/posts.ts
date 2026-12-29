import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Post, ProviderContext } from "../../providers/types";

const BASE_URL = "https://pornken.com";

function parseCards($: any, selector: string): Post[] {
  const posts: Post[] = [];
  $(selector).each((_: number, el: any) => {
    const card = $(el);
    const img = card.find("a > img").first();
    const a = card.find("a").first();
    const href = absUrl(a.attr("href"), BASE_URL);
    const title = cleanText(
      img.attr("alt") || a.attr("title") || card.find(".title").text(),
    );
    const image = getImgSrc(img, BASE_URL);
    if (!title || !href) return;
    posts.push({ title, link: href, image, aspectRatio: 16 / 9 });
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
    const clean = String(filter || "").replace(/^\/+|\/+$/g, "");
    const url = clean
      ? `${BASE_URL}/${clean}/page-${page}`
      : `${BASE_URL}/page-${page}`;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    return parseCards(
      providerContext.cheerio.load(html),
      "div.video-preview-screen.video-item.thumb-item",
    );
  } catch (err) {
    throwProviderError("Pornken", "posts", err);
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
    const url = `${BASE_URL}/page/${page}?s=${q}`;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    const $ = providerContext.cheerio.load(html);
    const byArticle = parseCards($, "article.post");
    if (byArticle.length > 0) return byArticle;
    return parseCards($, "div.video-preview-screen.video-item.thumb-item");
  } catch (err) {
    throwProviderError("Pornken", "search posts", err);
  }
};
