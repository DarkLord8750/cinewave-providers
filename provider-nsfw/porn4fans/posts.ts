import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { Post, ProviderContext } from "../../providers/types";

const BASE_URL = "https://www.porn4fans.com";

function parseItems($: any): Post[] {
  const posts: Post[] = [];
  $("div.item").each((_: number, elem: any) => {
    const el = $(elem);
    const a = el.find("a").first();
    const link = absUrl(a.attr("href"), BASE_URL);
    if (!link) return;
    const title = cleanText(a.attr("title") || el.find(".title").text());
    if (!title) return;
    const img = el.find("img").first();
    const webp = cleanText(img.attr("data-webp"));
    const image = webp
      ? absUrl(webp, BASE_URL)
      : getImgSrc(img, BASE_URL);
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
  const tmpl = String(filter || "onlyfans-videos/%d/").replace(/^\/+/, "");
  const path = tmpl.replace("%d", String(page || 1));
  const url = `${BASE_URL}/${path}`;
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
  const p = page || 1;
  const url = `${BASE_URL}/search/${q}/?mode=async&function=get_block&block_id=custom_list_videos_videos_list_search_result&q=${q}&category_ids&sort_by&from_videos=${p}&from_albums=${p}`;
  const html = await cxxxGetHtml(providerContext, url, {
    referer: `${BASE_URL}/`,
    signal,
  });
  const $ = providerContext.cheerio.load(html);
  return parseItems($);
}
