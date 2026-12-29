import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Post, ProviderContext } from "../../providers/types";
import { BASE_URL } from "./catalog";

function parsePosts(cheerio: ProviderContext["cheerio"], html: string, url: string): Post[] {
  const $ = cheerio.load(html);
  const posts: Post[] = [];
  $("div.content-wrap > div > div > div").each((_: number, elem: any) => {
    const el = $(elem);
    const title = cleanText(el.find("h4 a, h3 a, h2 a, a.entry-title").first().text());
    const link = absUrl(el.find("a").first().attr("href"), url);
    if (!title || !link) return;
    const image = getImgSrc(el.find("a img, img").first(), url);
    posts.push({ title, link, image });
  });
  return dedupeCxxxPosts(posts);
}

export const getPosts = async function ({
  filter,
  page = 1,
  signal,
  providerContext,
}: {
  filter: string;
  page?: number;
  filters?: Record<string, unknown>;
  providerValue?: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  try {
    const cleanFilter = String(filter || "ullu-a").replace(/^\/+|\/+$/g, "");
    const p = Math.max(1, page || 1);
    const url = p <= 1 ? `${BASE_URL}/${cleanFilter}/` : `${BASE_URL}/${cleanFilter}/page/${p}/`;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE_URL}/`,
      timeout: 20000,
      signal,
    });
    return parsePosts(providerContext.cheerio, html, url);
  } catch (err) {
    throwProviderError("Happy2hub", "getPosts", err);
  }
};

export const getSearchPosts = async function ({
  searchQuery,
  page = 1,
  signal,
  providerContext,
}: {
  searchQuery: string;
  page?: number;
  providerValue?: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  try {
    const q = String(searchQuery || "").trim();
    if (!q) return [];
    const encoded = encodeURIComponent(q).replace(/%20/g, "+");
    const p = Math.max(1, page || 1);
    const url = `${BASE_URL}/page/${p}?s=${encoded}`;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE_URL}/`,
      timeout: 20000,
      signal,
    });
    return parsePosts(providerContext.cheerio, html, url);
  } catch (err) {
    throwProviderError("Happy2hub", "getSearchPosts", err);
  }
};
