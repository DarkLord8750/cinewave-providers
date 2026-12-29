import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { Post, ProviderContext } from "../../providers/types";

const BASE_URL = "https://haho.moe";

function parseThumbList($: any): Post[] {
  const posts: Post[] = [];
  $("ul.thumb > li > a").each((_: number, elem: any) => {
    const el = $(elem);
    const link = absUrl(el.attr("href"), BASE_URL);
    if (!link) return;
    const img = el.find("img").first();
    const title = cleanText(
      el.attr("title") || el.find(".thumb-title").text() || img.attr("alt"),
    );
    if (!title) return;
    const image = getImgSrc(img, BASE_URL);
    posts.push({ title, link, image });
  });
  return dedupeCxxxPosts(posts);
}

function parseHomeSections($: any): Post[] {
  const posts: Post[] = [];
  $("#content > section li > a").each((_: number, elem: any) => {
    const el = $(elem);
    const link = absUrl(el.attr("href"), BASE_URL);
    if (!link) return;
    const img = el.find("img").first();
    const title = cleanText(
      el.find(".thumb-title").text() || el.attr("title") || img.attr("alt"),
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
  if (filter === "home") {
    const html = await cxxxGetHtml(providerContext, `${BASE_URL}/`, {
      referer: `${BASE_URL}/`,
      cookie: "loop-view=thumb",
      signal,
    });
    const $ = providerContext.cheerio.load(html);
    return parseHomeSections($);
  }

  const base = filter.startsWith("http")
    ? filter
    : `${BASE_URL}${filter.startsWith("/") ? filter : `/${filter}`}`;
  const sep = base.includes("?") ? "&" : "?";
  const url = `${base}${sep}page=${page || 1}`;
  const html = await cxxxGetHtml(providerContext, url, {
    referer: `${BASE_URL}/`,
    cookie: "loop-view=thumb",
    signal,
  });
  const $ = providerContext.cheerio.load(html);
  const thumbs = parseThumbList($);
  return thumbs.length > 0 ? thumbs : parseHomeSections($);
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
  const url = `${BASE_URL}/anime?q=${q}&page=${page || 1}`;
  const html = await cxxxGetHtml(providerContext, url, {
    referer: `${BASE_URL}/`,
    cookie: "loop-view=thumb",
    signal,
  });
  const $ = providerContext.cheerio.load(html);
  return parseThumbList($);
}
