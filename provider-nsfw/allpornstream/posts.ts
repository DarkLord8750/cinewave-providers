import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  parseJsonSafe,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Post, ProviderType } from "../../providers/types";

const BASE_URL = "https://allpornstream.com";
const PROVIDER_NAME = "AllPornStream";

function parseLdPosts($: any): Post[] {
  const posts: Post[] = [];
  $('script[type="application/ld+json"]').each((_: number, el: any) => {
    const raw = $(el).html() || $(el).text() || "";
    if (!raw.includes("ItemList")) return;
    const data = parseJsonSafe<any>(raw);
    const items = Array.isArray(data?.itemListElement) ? data.itemListElement : [];
    for (const item of items) {
      const title = cleanText(item?.name);
      const link = absUrl(item?.url, BASE_URL);
      const thumbRaw = Array.isArray(item?.thumbnailUrl)
        ? item.thumbnailUrl[0]
        : item?.thumbnailUrl;
      const image = absUrl(thumbRaw, BASE_URL);
      if (title && link) {
        posts.push({ title, link, image });
      }
    }
  });
  return dedupeCxxxPosts(posts);
}

export const getPosts = async function ({
  filter,
  page,
  signal,
  providerContext,
}: Parameters<ProviderType["GetHomePosts"]>[0]): Promise<Post[]> {
  try {
    const safeFilter = filter?.startsWith("?") ? filter : `?studio=${filter || "OnlyFans"}`;
    const url = `${BASE_URL}/posts${safeFilter}&page=${Math.max(1, page || 1)}`;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    const $ = providerContext.cheerio.load(html);
    return parseLdPosts($);
  } catch (err) {
    throwProviderError(PROVIDER_NAME, "getPosts", err);
  }
};

export const getSearchPosts = async function ({
  searchQuery,
  page,
  signal,
  providerContext,
}: Parameters<ProviderType["GetSearchPosts"]>[0]): Promise<Post[]> {
  try {
    const q = encodeURIComponent(cleanText(searchQuery));
    if (!q) return [];
    const url = `${BASE_URL}/posts?search=${q}&page=${Math.max(1, page || 1)}`;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    const $ = providerContext.cheerio.load(html);
    return parseLdPosts($);
  } catch (err) {
    throwProviderError(PROVIDER_NAME, "getSearchPosts", err);
  }
};
