import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Post, ProviderType } from "../../providers/types";

const BASE_URL = "https://pornmz.com";
const PROVIDER_NAME = "Pornmz";

function parseCards($: any): Post[] {
  const posts: Post[] = [];
  $(".videos-list a").each((_: number, el: any) => {
    const node = $(el);
    const title = cleanText(node.attr("title"));
    const link = absUrl(node.attr("href"), BASE_URL);
    if (!title || !link) return;
    const image =
      getImgSrc(node.find("img").first(), BASE_URL) ||
      absUrl(node.find("video").first().attr("poster"), BASE_URL);
    posts.push({ title, link, image });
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
    const p = Math.max(1, page || 1);
    const prefix = filter ? String(filter).replace(/\/+$/, "") : "";
    const url = `${BASE_URL}${prefix}/page/${p}/`;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    const $ = providerContext.cheerio.load(html);
    return parseCards($);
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
    const q = encodeURIComponent(cleanText(searchQuery)).replace(/%20/g, "+");
    if (!q) return [];
    const p = Math.max(1, page || 1);
    const url = `${BASE_URL}/page/${p}/?s=${q}`;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    const $ = providerContext.cheerio.load(html);
    return parseCards($);
  } catch (err) {
    throwProviderError(PROVIDER_NAME, "getSearchPosts", err);
  }
};
