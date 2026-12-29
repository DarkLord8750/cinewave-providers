import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { Post, ProviderContext } from "../../providers/types";

const BASE_URL = "https://javtiful.com";

function parseCards($: any): Post[] {
  const posts: Post[] = [];
  $("article.video-card:not(.video-card--partner)").each(
    (_: number, elem: any) => {
      const el = $(elem);
      const linkEl = el
        .find("a.video-card__thumbnail, a[href*='/video/']")
        .first();
      const link = absUrl(linkEl.attr("href"), BASE_URL);
      if (!link) return;
      const img = linkEl.find("img").first().length
        ? linkEl.find("img").first()
        : el.find("img").first();
      const alt = cleanText(img.attr("alt")).replace(/^Thumbnail for\s+/i, "");
      const title = cleanText(
        alt ||
          el.find("a.video-card__title").attr("title") ||
          el.find("a.video-card__title, h2, h3, h4").first().text(),
      );
      if (!title) return;
      const frontLazy = cleanText(img.attr("data-front-lazy-src"));
      const rawSrc =
        frontLazy && !/\.svg(?:[?#]|$)/i.test(frontLazy)
          ? absUrl(frontLazy, BASE_URL)
          : getImgSrc(img, BASE_URL);
      const image = /\.svg(?:[?#]|$)/i.test(rawSrc) ? "" : rawSrc;
      posts.push({ title, link, image });
    },
  );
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
  const cleanFilter = String(filter || "trending").replace(/^\/+/, "");
  const sep = cleanFilter.includes("?") ? "&" : "?";
  const url = `${BASE_URL}/${cleanFilter}${sep}page=${page || 1}`;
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
    /%20/g,
    "+",
  );
  if (!q) return [];
  const url = `${BASE_URL}/search?q=${q}&page=${page || 1}`;
  const html = await cxxxGetHtml(providerContext, url, {
    referer: `${BASE_URL}/`,
    signal,
  });
  const $ = providerContext.cheerio.load(html);
  return parseCards($);
}
