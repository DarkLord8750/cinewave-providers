import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  cxxxGetJson,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Post, ProviderContext } from "../../providers/types";
import { BASE_URL } from "./catalog";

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
    const cleanFilter = String(filter || "").replace(/^\/+|\/+$/g, "");
    const base = cleanFilter ? `${BASE_URL}/${cleanFilter}/` : `${BASE_URL}/`;
    const p = Math.max(1, page || 1);
    const url = p > 1 ? `${base}page/${p}/` : base;
    const html = await cxxxGetHtml(providerContext, url, { referer: `${BASE_URL}/`, signal });
    const $ = providerContext.cheerio.load(html);
    const posts: Post[] = [];
    $("article.thumb-block.video-preview-item").each((_: number, elem: any) => {
      const el = $(elem);
      const title = cleanText(el.find(".title").first().text());
      const link = absUrl(el.find("a").first().attr("href"), url);
      if (!title || !link) return;
      const image = getImgSrc(el.find("img").first(), url);
      posts.push({ title, link, image });
    });
    return dedupeCxxxPosts(posts);
  } catch (err) {
    throwProviderError("Mmsvibex", "getPosts", err);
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
    const url = `${BASE_URL}/wp-json/mmsvibe/v1/search-suggest?q=${encodeURIComponent(q)}`;
    const data = await cxxxGetJson<any[]>(providerContext, url, { referer: `${BASE_URL}/`, signal });
    if (!Array.isArray(data)) return [];
    const posts: Post[] = [];
    for (const item of data) {
      const title = cleanText(item?.title);
      const link = absUrl(item?.url, BASE_URL);
      if (!title || !link) continue;
      const image = absUrl(item?.thumbnail, BASE_URL);
      posts.push({ title, link, image });
    }
    return dedupeCxxxPosts(posts);
  } catch (err) {
    throwProviderError("Mmsvibex", "getSearchPosts", err);
  }
};
