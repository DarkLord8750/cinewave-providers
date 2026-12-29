import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { Post, ProviderContext } from "../../providers/types";

const BASE_URL = "https://hstream.moe";

function parseCards($: any): Post[] {
  const posts: Post[] = [];
  $("div.items-center div.w-full > a").each((_: number, elem: any) => {
    const el = $(elem);
    const link = absUrl(el.attr("href"), BASE_URL);
    if (!link) return;
    const img = el.find("img").first();
    const title = cleanText(img.attr("alt") || el.attr("title") || el.text());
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
  const base = filter.startsWith("http")
    ? filter
    : `${BASE_URL}${filter.startsWith("/") ? filter : `/${filter}`}`;
  const sep = base.includes("?") ? "&" : "?";
  const url = `${base}${sep}page=${page || 1}`;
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
  const q = encodeURIComponent(String(searchQuery || "").trim());
  if (!q) return [];
  const url = `${BASE_URL}/search?search=${q}&page=${page || 1}`;
  const html = await cxxxGetHtml(providerContext, url, {
    referer: `${BASE_URL}/`,
    signal,
  });
  const $ = providerContext.cheerio.load(html);
  return parseCards($);
}
