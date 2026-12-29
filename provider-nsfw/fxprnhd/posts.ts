import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Post, ProviderType } from "../../providers/types";

const BASE_URL = "https://fxpornhd.com";
const PROVIDER_NAME = "FXPrnHD";

function parseCards($: any, selector: string): Post[] {
  const posts: Post[] = [];
  $(selector).each((_: number, el: any) => {
    const node = $(el);
    const title = cleanText(node.find("span.title").first().text());
    const link = absUrl(node.find("a[href]").first().attr("href"), BASE_URL);
    if (!title || !link) return;
    const mediaEl = node.find("img, video").first();
    const image =
      getImgSrc(mediaEl, BASE_URL) ||
      absUrl(mediaEl.attr("poster"), BASE_URL);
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
    const prefix = filter ? String(filter).replace(/\/+$/, "") : "";
    const p = Math.max(1, page || 1);
    const url = `${BASE_URL}${prefix}/page/${p}`;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    const $ = providerContext.cheerio.load(html);
    return parseCards($, "article");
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
    const url = `${BASE_URL}/?s=${q}&page=${p}`;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
      headers: { "X-Requested-With": "XMLHttpRequest" },
    });
    const $ = providerContext.cheerio.load(html);
    const list = parseCards($, "div.videos-list > article");
    return list.length > 0 ? list : parseCards($, "article");
  } catch (err) {
    throwProviderError(PROVIDER_NAME, "getSearchPosts", err);
  }
};
