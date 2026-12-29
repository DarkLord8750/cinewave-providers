import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Post, ProviderContext } from "../../providers/types";

const BASE_URL = "https://xnhau.im";

function selectorFor(filter: string): string {
  if (filter === "/") return "#list_videos_videos_watched_right_now_items .item";
  if (filter === "/clip-sex-hay/" || filter === "/clip-sex-hot/") {
    return "#list_videos_common_videos_list_items .item";
  }
  return ".main-container .list-videos .item";
}

function parseCards($: any, selector: string): Post[] {
  const posts: Post[] = [];
  $(selector).each((_: number, el: any) => {
    const card = $(el);
    const a = card.find("a").first();
    const href = absUrl(a.attr("href"), BASE_URL);
    const title = cleanText(
      a.find("strong.title").text() || a.attr("title") || "",
    );
    if (!title || !href) return;
    const img = a.find(".img img.thumb, img").first();
    const image =
      absUrl(img.attr("data-webp") || img.attr("data-original") || "", BASE_URL) ||
      getImgSrc(img, BASE_URL);
    posts.push({ title, link: href, image, aspectRatio: 16 / 9 });
  });
  return dedupeCxxxPosts(posts);
}

export const getPosts = async ({
  filter = "/",
  page = 1,
  signal,
  providerContext,
}: {
  filter?: string;
  page?: number;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> => {
  try {
    if (page > 1 && filter !== "/clip-sex-moi/") return [];
    const clean = filter.replace(/\/+$/, "");
    const path =
      page > 1 && filter === "/clip-sex-moi/" ? `${clean}/${page}/` : filter;
    const url = absUrl(path, BASE_URL);
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    const $ = providerContext.cheerio.load(html);
    const primary = parseCards($, selectorFor(filter));
    if (primary.length > 0) return primary;
    return parseCards($, ".list-videos .item");
  } catch (err) {
    throwProviderError("Xnhau", "posts", err);
  }
};

export const getSearchPosts = async ({
  searchQuery,
  page = 1,
  signal,
  providerContext,
}: {
  searchQuery: string;
  page?: number;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> => {
  try {
    if (page > 1) return [];
    const q = encodeURIComponent(String(searchQuery || "").trim());
    if (!q) return [];
    const html = await cxxxGetHtml(
      providerContext,
      `${BASE_URL}/search/${q}/`,
      { referer: `${BASE_URL}/`, signal },
    );
    const $ = providerContext.cheerio.load(html);
    const primary = parseCards($, "#list_videos_videos_list_search_result_items .item");
    if (primary.length > 0) return primary;
    return parseCards($, ".list-videos .item");
  } catch (err) {
    throwProviderError("Xnhau", "search posts", err);
  }
};
