import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Post, ProviderContext } from "../../providers/types";
import { BASE_URL } from "./catalog";

function parsePosts(
  cheerio: ProviderContext["cheerio"],
  html: string,
  url: string,
  selector: string,
): Post[] {
  const $ = cheerio.load(html);
  const posts: Post[] = [];
  $(selector).each((_: number, elem: any) => {
    const el = $(elem);
    const a = el.find("a").first();
    const link = absUrl(a.attr("href"), url);
    const title = cleanText(a.attr("title") || a.text());
    if (!link || !title) return;
    const image = getImgSrc(el.find("img").first(), url);
    posts.push({ title, link, image });
  });
  return dedupeCxxxPosts(posts);
}

export const getPosts = async function ({
  filter,
  page = 1,
  signal,
  providerContext,
}: {
  filter: string;
  page?: number;
  filters?: Record<string, unknown>;
  providerValue?: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  try {
    const cleanFilter = String(filter || "").replace(/^\/+|\/+$/g, "");
    const p = Math.max(1, page || 1);
    const url = cleanFilter
      ? `${BASE_URL}/${cleanFilter}/page/${p}`
      : `${BASE_URL}/page/${p}`;
    const html = await cxxxGetHtml(providerContext, url, { referer: `${BASE_URL}/`, signal });
    return parsePosts(providerContext.cheerio, html, url, "div.videos-list > article.post");
  } catch (err) {
    throwProviderError("UncutMaza", "getPosts", err);
  }
};

export const getSearchPosts = async function ({
  searchQuery,
  page = 1,
  signal,
  providerContext,
}: {
  searchQuery: string;
  page?: number;
  providerValue?: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  try {
    const q = String(searchQuery || "").trim();
    if (!q) return [];
    const p = Math.max(1, page || 1);
    const url = `${BASE_URL}/page/${p}?s=${encodeURIComponent(q)}`;
    const html = await cxxxGetHtml(providerContext, url, { referer: `${BASE_URL}/`, signal });
    return parsePosts(providerContext.cheerio, html, url, "article.post");
  } catch (err) {
    throwProviderError("UncutMaza", "getSearchPosts", err);
  }
};
