import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Post, ProviderType } from "../../providers/types";

const BASE_URL = "https://xxxparodyhd.net";
const PROVIDER_NAME = "BluMovies";

function parseCards($: any): Post[] {
  const posts: Post[] = [];
  $("article.card").each((_: number, el: any) => {
    const node = $(el);
    const link = absUrl(node.find("a[href]").first().attr("href"), BASE_URL);
    const title =
      cleanText(node.find("div.card__b h2").first().text()) ||
      cleanText(node.find("a img").first().attr("alt"));
    const image =
      getImgSrc(node.find("a img").first(), BASE_URL) ||
      getImgSrc(node.find("img").first(), BASE_URL);
    if (title && link) {
      posts.push({ title, link, image });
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
    const p = Math.max(1, page || 1);
    const path = (filter || "/page/%d/").replace("%d", String(p));
    const url = absUrl(path, BASE_URL);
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
    const q = encodeURIComponent(cleanText(searchQuery));
    if (!q) return [];
    const p = Math.max(1, page || 1);
    const url = p <= 1 ? `${BASE_URL}/?s=${q}` : `${BASE_URL}/page/${p}/?s=${q}`;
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
