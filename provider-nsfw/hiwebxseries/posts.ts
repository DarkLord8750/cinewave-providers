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

function parseVideoBoxes($: any, url: string): Post[] {
  const posts: Post[] = [];
  $("li.godx-box").each((_: number, elem: any) => {
    const el = $(elem);
    const anchor = el.find("a").first();
    const link = absUrl(anchor.attr("href"), url);
    const title = cleanText(el.find("h2.vtitle").first().text() || anchor.find("img").first().attr("alt"));
    if (!link || !title) return;
    const image = getImgSrc(anchor.find("img").first(), url);
    posts.push({ title, link, image });
  });
  return dedupeCxxxPosts(posts);
}

function parseSeriesBoxes($: any, url: string): Post[] {
  const posts: Post[] = [];
  $("a.video.blk").each((_: number, elem: any) => {
    const el = $(elem);
    const link = absUrl(el.attr("href"), url);
    const title = cleanText(el.find("span.name").first().text());
    if (!link || !title) return;
    const style = String(el.attr("style") || "");
    const m = /url\(\s*['"]?([^'")]+)['"]?\s*\)/i.exec(style);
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
    const url = !cleanFilter
      ? p === 1
        ? `${BASE_URL}/`
        : `${BASE_URL}/page/${p}/`
      : p === 1
        ? `${BASE_URL}/${cleanFilter}/`
        : `${BASE_URL}/${cleanFilter}/page/${p}/`;
    const html = await cxxxGetHtml(providerContext, url, { referer: `${BASE_URL}/`, signal });
    const $ = providerContext.cheerio.load(html);
    return !cleanFilter ? parseVideoBoxes($, url) : parseSeriesBoxes($, url);
  } catch (err) {
    throwProviderError("HiWebXSeries", "getPosts", err);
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
    if (!q || (page && page > 1)) return [];
    const url = `${BASE_URL}/search/${encodeURIComponent(q)}`;
    const html = await cxxxGetHtml(providerContext, url, { referer: `${BASE_URL}/`, signal });
    const $ = providerContext.cheerio.load(html);
    return parseVideoBoxes($, url);
  } catch (err) {
    throwProviderError("HiWebXSeries", "getSearchPosts", err);
  }
};
