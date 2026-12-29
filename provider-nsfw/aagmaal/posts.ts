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

function parsePosts(cheerio: ProviderContext["cheerio"], html: string, url: string): Post[] {
  const $ = cheerio.load(html);
  const posts: Post[] = [];
  $("article.loop-video").each((_: number, elem: any) => {
    const el = $(elem);
    const anchor = el.find("a").first();
    const link = absUrl(anchor.attr("href"), url);
    const title = cleanText(anchor.attr("title") || anchor.text());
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
    const url = !cleanFilter
      ? p === 1
        ? `${BASE_URL}/`
        : `${BASE_URL}/page/${p}/`
      : p === 1
        ? `${BASE_URL}/${cleanFilter}/`
        : `${BASE_URL}/${cleanFilter}/page/${p}/`;
    const html = await cxxxGetHtml(providerContext, url, { referer: `${BASE_URL}/`, signal });
    return parsePosts(providerContext.cheerio, html, url);
  } catch (err) {
    throwProviderError("Aagmaal", "getPosts", err);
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
    const url = `${BASE_URL}/page/${p}/?s=${encodeURIComponent(q)}`;
    const html = await cxxxGetHtml(providerContext, url, { referer: `${BASE_URL}/`, signal });
    return parsePosts(providerContext.cheerio, html, url);
  } catch (err) {
    throwProviderError("Aagmaal", "getSearchPosts", err);
  }
};
