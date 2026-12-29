import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Post, ProviderContext } from "../../providers/types";

const BASE_URL = "https://taboodaddy.com";

function parseCards($: any): Post[] {
  const posts: Post[] = [];
  $("div.video-block, div.thumb-block, article.loop-video").each(
    (_: number, el: any) => {
      const card = $(el);
      const a = card.find("a.thumb[href], a[href]").first();
      const rawHref = String(a.attr("href") || "").trim();
      if (
        !rawHref ||
        rawHref.includes("/category/") ||
        rawHref.includes("/page/") ||
        rawHref.includes("/tag/") ||
        rawHref.includes("?s=") ||
        rawHref.includes("/feed")
      ) {
        return;
      }
      const href = absUrl(rawHref, BASE_URL);
      if (!href) return;
      const img = card.find("img").first();
      const title = cleanText(
        card.find(".title, h2, h3, .entry-title").first().text() ||
          a.attr("title") ||
          img.attr("alt"),
      );
      if (!title) return;
      const image = getImgSrc(img, BASE_URL);
      posts.push({ title, link: href, image, aspectRatio: 16 / 9 });
    },
  );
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
    const base = clean ? `${BASE_URL}/${clean}/` : `${BASE_URL}/`;
    const url = page > 1 ? `${base}page/${page}/` : base;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    return parseCards(providerContext.cheerio.load(html));
  } catch (err) {
    throwProviderError("Taboodaddy", "posts", err);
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
    const url =
      page > 1 ? `${BASE_URL}/page/${page}/?s=${q}` : `${BASE_URL}/?s=${q}`;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    return parseCards(providerContext.cheerio.load(html));
  } catch (err) {
    throwProviderError("Taboodaddy", "search posts", err);
  }
};
