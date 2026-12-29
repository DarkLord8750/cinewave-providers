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

function capitalize(str: string): string {
  const s = cleanText(str);
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : "";
}

export function parseAsianpinayCards($: any, url: string, selector = "div.video-block"): Post[] {
  const posts: Post[] = [];
  $(selector).each((_: number, elem: any) => {
    const el = $(elem);
    const thumb = el.find("a.thumb").first();
    const link = absUrl(thumb.attr("href") || el.find("a").first().attr("href"), url);
    const title = capitalize(
      el.find("span.title, span").first().text() || thumb.attr("title") || el.find("a").first().attr("title") || "",
    );
    if (!link || !title) return;
    const image = getImgSrc(el.find("a.thumb > img, img").first(), url);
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
    const raw = String(filter || "?filter=latest").trim();
    const p = Math.max(1, page || 1);
    let url: string;
    if (raw.startsWith("?")) {
      url = p <= 1 ? `${BASE_URL}/${raw}` : `${BASE_URL}/page/${p}/${raw}`;
    } else {
      const cleanFilter = raw.replace(/^\/+|\/+$/g, "");
      url = p <= 1 ? `${BASE_URL}/${cleanFilter}/` : `${BASE_URL}/${cleanFilter}/page/${p}/`;
    }
    const html = await cxxxGetHtml(providerContext, url, { referer: `${BASE_URL}/`, signal });
    const $ = providerContext.cheerio.load(html);
    return parseAsianpinayCards($, url);
  } catch (err) {
    throwProviderError("Asianpinay", "getPosts", err);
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
    const p = Math.max(1, page || 1);
    const url =
      p <= 1
        ? `${BASE_URL}/?s=${encodeURIComponent(q)}`
        : `${BASE_URL}/page/${p}/?s=${encodeURIComponent(q)}`;
    const html = await cxxxGetHtml(providerContext, url, { referer: `${BASE_URL}/`, signal });
    const $ = providerContext.cheerio.load(html);
    return parseAsianpinayCards($, url);
  } catch (err) {
    throwProviderError("Asianpinay", "getSearchPosts", err);
  }
};
