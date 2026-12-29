import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Post, ProviderContext } from "../../providers/types";

const BASE_URL = "https://tabooporn.to";

function blockIdFor(path: string): string {
  if (path.startsWith("most-popular")) return "list_videos_most_popular_videos";
  if (path.startsWith("top-rated")) return "list_videos_top_rated_videos";
  return "list_videos_most_recent_videos";
}

function parseCards($: any): Post[] {
  const posts: Post[] = [];
  $("div.item, div.video-item").each((_: number, el: any) => {
    const card = $(el);
    const a = card.find('a[href*="/video/"]').first();
    const href = absUrl(a.attr("href"), BASE_URL);
    if (!href || !href.includes("/video/")) return;
    const img = card.find("img").first();
    const title = cleanText(
      card.find(".title, .video-title").first().text() ||
        a.attr("title") ||
        img.attr("alt"),
    );
    if (!title) return;
    const image =
      absUrl(img.attr("data-original") || "", BASE_URL) ||
      getImgSrc(img, BASE_URL);
    posts.push({ title, link: href, image, aspectRatio: 16 / 9 });
  });
  return dedupeCxxxPosts(posts);
}

export const getPosts = async ({
  filter = "",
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
    const clean = String(filter || "").replace(/^\/+|\/+$/g, "");
    const url =
      page > 1
        ? `${BASE_URL}/?mode=async&function=get_block&block_id=${blockIdFor(clean)}&sort_by=post_date&from=${page}`
        : clean
          ? `${BASE_URL}/${clean}/`
          : `${BASE_URL}/`;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    return parseCards(providerContext.cheerio.load(html));
  } catch (err) {
    throwProviderError("Tabooporn", "posts", err);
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
    const q = encodeURIComponent(String(searchQuery || "").trim());
    if (!q) return [];
    const url =
      page > 1
        ? `${BASE_URL}/search/${q}/?from=${page}`
        : `${BASE_URL}/search/${q}/`;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    return parseCards(providerContext.cheerio.load(html));
  } catch (err) {
    throwProviderError("Tabooporn", "search posts", err);
  }
};
