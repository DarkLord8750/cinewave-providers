import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Post, ProviderContext } from "../../providers/types";

const BASE_URL = "https://vlxx.sex";

function parseCards($: any, selector: string): Post[] {
  const posts: Post[] = [];
  $(selector).each((_: number, el: any) => {
    const card = $(el);
    const a = card.find("a").first();
    const href = absUrl(a.attr("href"), BASE_URL);
    if (!href) return;
    const img = card.find("img, .video-image").first();
    const title = cleanText(
      card.find("div.video-name, .video-name").first().text() ||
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
    if (page > 1) return [];
    const html = await cxxxGetHtml(providerContext, `${BASE_URL}/`, {
      referer: `${BASE_URL}/`,
      signal,
    });
    return parseCards(
      providerContext.cheerio.load(html),
      "div#video-list > div.video-item",
    );
  } catch (err) {
    throwProviderError("Vlxx", "posts", err);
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
    const items = parseCards($, "#container .box .video-list .video-item");
    if (items.length > 0) return items;
    return parseCards($, "#container .box .video-list");
  } catch (err) {
    throwProviderError("Vlxx", "search posts", err);
  }
};
