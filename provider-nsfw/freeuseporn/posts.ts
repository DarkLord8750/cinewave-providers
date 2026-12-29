import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { Post, ProviderContext } from "../../providers/types";

const BASE_URL = "https://www.freeuseporn.com";

function parseCards($: any): Post[] {
  const posts: Post[] = [];
  $("a.thumb-wrap-link").each((_: number, elem: any) => {
    const el = $(elem);
    const href = String(el.attr("href") || "");
    if (!href.includes("/video/")) return;
    const link = absUrl(href, BASE_URL);
    if (!link) return;
    const img = el.find("img").first();
    const fallback = href.split("/").pop()?.replace(/-/g, " ") || "";
    const title = cleanText(
      el.find("h3").first().text() ||
        img.attr("title") ||
        img.attr("alt") ||
        fallback,
    );
    if (!title) return;
    const image = getImgSrc(img, BASE_URL);
    posts.push({ title, link, image });
  });
  return dedupeCxxxPosts(posts);
}

export async function getPosts({
  filter,
  page = 1,
  signal,
  providerContext,
}: {
  filter: string;
  page: number;
  filters?: Record<string, unknown>;
  providerValue?: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  const path = String(filter || "").replace(/^\/+|\/+$/g, "");
  const base = path ? `${BASE_URL}/${path}` : `${BASE_URL}/`;
  const url = page > 1 ? `${base}?page=${page}` : base;
  const html = await cxxxGetHtml(providerContext, url, {
    referer: `${BASE_URL}/`,
    signal,
  });
  const $ = providerContext.cheerio.load(html);
  return parseCards($);
}

export async function getSearchPosts({
  searchQuery,
  page = 1,
  signal,
  providerContext,
}: {
  searchQuery: string;
  page: number;
  providerValue?: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  const q = encodeURIComponent(String(searchQuery || "").trim()).replace(
    /\+/g,
    "%20",
  );
  if (!q) return [];
  const base = `${BASE_URL}/search/videos/${q}`;
  const url = page > 1 ? `${base}?page=${page}` : base;
  const html = await cxxxGetHtml(providerContext, url, {
    referer: `${BASE_URL}/`,
    signal,
  });
  const $ = providerContext.cheerio.load(html);
  return parseCards($);
}
