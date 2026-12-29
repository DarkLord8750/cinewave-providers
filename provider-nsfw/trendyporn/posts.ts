import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { Post, ProviderContext } from "../../providers/types";

const BASE_URL = "https://www.trendyporn.com";

function parseItems($: any): Post[] {
  const posts: Post[] = [];
  let elems = $(
    "#wrapper > div.container > div:nth-child(4) > div div.well-sm",
  );
  if (elems.length === 0) {
    elems = $("div.well-sm");
  }
  elems.each((_: number, elem: any) => {
    const el = $(elem);
    const a = el.find("a").first();
    const link = absUrl(a.attr("href"), BASE_URL);
    if (!link) return;
    const img = el.find("img").first();
    const title = cleanText(a.attr("title") || img.attr("alt") || a.text());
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
  const path = String(filter || "").replace(/^\/+/, "");
  const normalized = path && !path.endsWith("/") ? `${path}/` : path;
  const url = `${BASE_URL}/${normalized}page${page || 1}.html`;
  const html = await cxxxGetHtml(providerContext, url, {
    referer: `${BASE_URL}/`,
    signal,
  });
  const $ = providerContext.cheerio.load(html);
  return parseItems($);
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
  const url = `${BASE_URL}/search/${q}/page${page || 1}.html`;
  const html = await cxxxGetHtml(providerContext, url, {
    referer: `${BASE_URL}/`,
    signal,
  });
  const $ = providerContext.cheerio.load(html);
  return parseItems($);
}
