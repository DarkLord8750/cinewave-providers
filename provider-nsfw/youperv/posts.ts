import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  cxxxPost,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Post, ProviderContext } from "../../providers/types";

export const BASE_URL = "https://youperv.com";

function parseYoupervCards($: any): Post[] {
  const posts: Post[] = [];
  $("a.item-link, div.item-in").each((_: number, elem: any) => {
    const el = $(elem);
    const tag = String(el.prop("tagName") || "").toLowerCase();
    const a = tag === "a" ? el : el.find("a[href]").first();
    const rawHref = String(a.attr("href") || "").trim();
    if (!rawHref || !rawHref.includes(".html")) return;
    if (rawHref.includes("/page/") || rawHref.includes("?")) return;
    const link = absUrl(rawHref, BASE_URL);
    if (!link) return;
    const img = el.find("img.poster, img[src]").first().length
      ? el.find("img.poster, img[src]").first()
      : a.find("img[src]").first();
    const title = cleanText(
      el.find(".item-title, h2").first().text() ||
        img.attr("alt") ||
        img.attr("title") ||
        a.attr("title"),
    );
    if (!title) return;
    const image = getImgSrc(img, BASE_URL);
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
    const clean = String(filter || "").replace(/^\/+|\/+$/g, "");
    const base = clean ? `${BASE_URL}/${clean}/` : `${BASE_URL}/`;
    const url = safePage > 1 ? `${base}page/${safePage}/` : base;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    return parseYoupervCards(providerContext.cheerio.load(html));
  } catch (err) {
    throwProviderError("Youperv", "posts", err);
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
    const postRes = await cxxxPost(
      providerContext,
      `${BASE_URL}/`,
      `do=search&subaction=search&story=${encodeURIComponent(q)}`,
      {
        referer: `${BASE_URL}/`,
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        signal,
      },
    );
    let posts = parseYoupervCards(providerContext.cheerio.load(postRes.text || ""));
    if (posts.length === 0) {
      const altHtml = await cxxxGetHtml(
        providerContext,
        `${BASE_URL}/?do=search&subaction=search&story=${encodeURIComponent(q)}`,
        { referer: `${BASE_URL}/`, signal },
      );
      posts = parseYoupervCards(providerContext.cheerio.load(altHtml));
    }
    return posts;
  } catch (err) {
    throwProviderError("Youperv", "search posts", err);
  }
};
