import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Post, ProviderContext } from "../../providers/types";
import { BASE_URL } from "./catalog";

function parsePosts(cheerio: ProviderContext["cheerio"], html: string, url: string): Post[] {
  const $ = cheerio.load(html);
  const posts: Post[] = [];
  $("div.videos a").each((_: number, elem: any) => {
    const el = $(elem);
    const link = absUrl(el.attr("href"), url);
    const title = cleanText(el.attr("title") || el.text());
    if (!link || !title) return;
    const style = String(el.attr("style") || "");
    const m = /background-image\s*:\s*url\(\s*['"]?([^'")]+)['"]?\s*\)/i.exec(style);
    const image = m ? absUrl(m[1], url) : "";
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
    return parsePosts(providerContext.cheerio, html, url);
  } catch (err) {
    throwProviderError("Xmaza", "getPosts", err);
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
    const url =
      p <= 1
        ? `${BASE_URL}/?s=${encodeURIComponent(q)}`
        : `${BASE_URL}/page/${p}/?s=${encodeURIComponent(q)}`;
    const html = await cxxxGetHtml(providerContext, url, { referer: `${BASE_URL}/`, signal });
    return parsePosts(providerContext.cheerio, html, url);
  } catch (err) {
    throwProviderError("Xmaza", "getSearchPosts", err);
  }
};
