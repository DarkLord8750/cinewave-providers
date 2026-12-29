import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Post, ProviderContext } from "../../providers/types";
import { getTellyBaseUrl } from "./catalog";

function getProperLink(uri: string, baseUrl: string): string {
  if (uri.includes("/episodes/")) {
    const after = uri.split("/episodes/")[1] || "";
    const m = /(.+?)-season/i.exec(after);
    if (m) return `${baseUrl}/tvshows/${m[1]}`;
  }
  if (uri.includes("/seasons/")) {
    const after = uri.split("/seasons/")[1] || "";
    const m = /(.+?)-season/i.exec(after);
    if (m) return `${baseUrl}/tvshows/${m[1]}`;
  }
  return uri;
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
    const baseUrl = await getTellyBaseUrl(providerContext, signal);
    const cleanFilter = String(filter || `release/${new Date().getFullYear()}`).replace(/^\/+|\/+$/g, "");
    const p = Math.max(1, page || 1);
    const url = p <= 1 ? `${baseUrl}/${cleanFilter}/` : `${baseUrl}/${cleanFilter}/page/${p}/`;
    const html = await cxxxGetHtml(providerContext, url, { referer: `${baseUrl}/`, signal });
    const $ = providerContext.cheerio.load(html);
    const posts: Post[] = [];

    $("div.items.normal article, div#archive-content article, div.items.full article").each(
      (_: number, elem: any) => {
        const el = $(elem);
        const a = el.find("h3 > a").first();
        const title = cleanText(a.text());
        const rawHref = absUrl(a.attr("href"), url);
        if (!title || !rawHref) return;
        const link = getProperLink(rawHref, baseUrl);
        const imgs = el.find("div.poster img");
        let image = getImgSrc(imgs.last(), url);
        if (/\.gif(?:[?#]|$)/i.test(image)) {
          image = absUrl(imgs.first().attr("data-wpfc-original-src") || "", url);
        }
        const tag = cleanText(el.find("span.quality").first().text());
        posts.push({ title, link, image, ...(tag ? { tag } : {}) });
      },
    );
    return dedupeCxxxPosts(posts);
  } catch (err) {
    throwProviderError("TollyPro", "getPosts", err);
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
    if (!q || (page && page > 1)) return [];
    const baseUrl = await getTellyBaseUrl(providerContext, signal);
    const url = `${baseUrl}/search/${encodeURIComponent(q)}`;
    const html = await cxxxGetHtml(providerContext, url, { referer: `${baseUrl}/`, signal });
    const $ = providerContext.cheerio.load(html);
    const posts: Post[] = [];
    $("div.result-item").each((_: number, elem: any) => {
      const el = $(elem);
      const a = el.find("div.title > a").first();
      const title = cleanText(a.text().replace(/\(\d{4}\)/g, ""));
      const rawHref = absUrl(a.attr("href"), url);
      if (!title || !rawHref) return;
      const link = getProperLink(rawHref, baseUrl);
      const image = getImgSrc(el.find("img").first(), url);
      posts.push({ title, link, image });
    });
    return dedupeCxxxPosts(posts);
  } catch (err) {
    throwProviderError("TollyPro", "getSearchPosts", err);
  }
};
