import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Post, ProviderContext } from "../../providers/types";

const BASE_URL = "https://x-x-x.tube";
const COOKIE = "kt_tcookie=1; kt_is_visited=1";

function parseCards($: any): Post[] {
  const posts: Post[] = [];
  $("div.thumb-inner").each((_: number, el: any) => {
    const card = $(el);
    const a = card.find("a[href]").first();
    const rawHref = String(a.attr("href") || "").trim();
    if (!rawHref || rawHref.startsWith("#") || rawHref.startsWith("javascript")) {
      return;
    }
    const href = absUrl(rawHref, BASE_URL);
    if (!href || !href.includes("/videos/")) return;
    const img = card.find("div.img img, img").first();
    const title = cleanText(
      card.find("div.title, .info-thumb .title").first().text() ||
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
    const isRoot = !filter || filter === "/";
    if (isRoot && page > 1) return [];
    const clean = filter.replace(/\/+$/, "");
    const url = isRoot
      ? `${BASE_URL}/`
      : page <= 1
        ? `${BASE_URL}${clean}/`
        : `${BASE_URL}${clean}/${page}/`;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE_URL}/`,
      cookie: COOKIE,
      signal,
    });
    return parseCards(providerContext.cheerio.load(html));
  } catch (err) {
    throwProviderError("XXXTube", "posts", err);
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
      page <= 1
        ? `${BASE_URL}/search/${q}/`
        : `${BASE_URL}/search/${q}/${page}/`;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE_URL}/`,
      cookie: COOKIE,
      signal,
    });
    return parseCards(providerContext.cheerio.load(html));
  } catch (err) {
    throwProviderError("XXXTube", "search posts", err);
  }
};
