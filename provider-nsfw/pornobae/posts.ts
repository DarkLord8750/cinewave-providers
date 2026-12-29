import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Post, ProviderType } from "../../providers/types";

const BASE_URL = "https://pornobae.com";
const PROVIDER_NAME = "Pornobae";

function parseCards($: any, selector: string): Post[] {
  const posts: Post[] = [];
  $(selector).each((_: number, el: any) => {
    const node = $(el);
    const link = absUrl(node.find("a[href]").first().attr("href"), BASE_URL);
    if (!link) return;
    const rawTitle =
      cleanText(node.find("header span").first().text()) ||
      cleanText(node.find("a[title]").first().attr("title"));
    const titleParts = rawTitle.split(" – ");
    const title = cleanText(
      titleParts.length > 1 ? titleParts.slice(1).join(" – ") : rawTitle,
    );
    if (!title) return;
    const image =
      getImgSrc(node.find("img").first(), BASE_URL) ||
      absUrl(node.attr("data-main-thumb"), BASE_URL);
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
    const cleanFilter = String(filter || "category/brazzers").replace(/^\/+|\/+$/g, "");
    const p = Math.max(1, page || 1);
    const url = p === 1 ? `${BASE_URL}/${cleanFilter}` : `${BASE_URL}/${cleanFilter}/page/${p}`;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    const $ = providerContext.cheerio.load(html);
    return parseCards($, "div.videos-list article, #primary article");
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
    const p = Math.max(1, page || 1);
    const url = `${BASE_URL}/search/${q}/page/${p}`;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    const $ = providerContext.cheerio.load(html);
    return parseCards($, "#primary article");
  } catch (err) {
    throwProviderError(PROVIDER_NAME, "getSearchPosts", err);
  }
};
