import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { Post, ProviderContext } from "../../providers/types";

const BASE_URL = "https://www.freepornvideos.xxx";

function createSlug(input: string): string {
  return String(input || "")
    .replace(/[^a-zA-Z0-9\s]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .toLowerCase();
}

function parseItems($: any, selector: string): Post[] {
  const posts: Post[] = [];
  $(selector).each((_: number, elem: any) => {
    const el = $(elem);
    const a = el.find("a").first();
    const link = absUrl(a.attr("href"), BASE_URL);
    if (!link) return;
    const title = cleanText(el.find("strong.title").first().text() || a.attr("title"));
    if (!title) return;
    const image = getImgSrc(a.find("img").first(), BASE_URL);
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
  const path = String(filter || "most-popular/week").replace(/^\/+|\/+$/g, "");
  const url = `${BASE_URL}/${path}/${page || 1}/`;
  const html = await cxxxGetHtml(providerContext, url, {
    referer: `${BASE_URL}/`,
    signal,
  });
  const $ = providerContext.cheerio.load(html);
  return parseItems($, "#list_videos_common_videos_list_items > div.item");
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
  const slug = createSlug(searchQuery);
  if (!slug) return [];
  const url = `${BASE_URL}/search/${slug}/${page || 1}`;
  const html = await cxxxGetHtml(providerContext, url, {
    referer: `${BASE_URL}/`,
    signal,
  });
  const $ = providerContext.cheerio.load(html);
  return parseItems(
    $,
    "#custom_list_videos_videos_list_search_result_items > div.item",
  );
}
