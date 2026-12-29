import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Post, ProviderContext } from "../../providers/types";

const BASE_URL = "https://www.aflamk1.net";
const SITE_REFERER = `${BASE_URL}/`;

function encodePathSegments(path: string): string {
  return path
    .split("/")
    .filter(Boolean)
    .map((seg) => encodeURIComponent(seg))
    .join("/");
}

function parseCards($: any): Post[] {
  const posts: Post[] = [];
  $("div.item > a[href][title]").each((_: number, el: any) => {
    const a = $(el);
    const href = absUrl(a.attr("href"), BASE_URL);
    if (!href || !href.startsWith(BASE_URL)) return;
    const title = cleanText(a.attr("title") || a.find("strong.title").text());
    if (!title) return;
    const img = a.find("img").first();
    const image =
      absUrl(img.attr("data-original") || img.attr("data-webp") || "", BASE_URL) ||
      getImgSrc(img, BASE_URL);
    posts.push({ title, link: href, image, aspectRatio: 16 / 9 });
  });
  return dedupeCxxxPosts(posts);
}

export const getPosts = async ({
  filter = "latest-updates",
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
    const path = encodePathSegments(String(filter || "latest-updates"));
    const url =
      page <= 1 ? `${BASE_URL}/${path}/` : `${BASE_URL}/${path}/${page}/`;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: SITE_REFERER,
      signal,
    });
    return parseCards(providerContext.cheerio.load(html));
  } catch (err) {
    throwProviderError("Aflamk1", "posts", err);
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
    const q = String(searchQuery || "")
      .trim()
      .replace(/\s+/g, "-");
    if (!q) return [];
    const encoded = encodeURIComponent(q);
    const url =
      page <= 1
        ? `${BASE_URL}/search/${encoded}/`
        : `${BASE_URL}/search/${encoded}/?from_videos=${page}`;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: SITE_REFERER,
      signal,
    });
    return parseCards(providerContext.cheerio.load(html));
  } catch (err) {
    throwProviderError("Aflamk1", "search posts", err);
  }
};
