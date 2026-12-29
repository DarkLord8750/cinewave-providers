import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Post, ProviderType } from "../../providers/types";

const BASE_URL = "https://internetchicks.com";
const PROVIDER_NAME = "InternetChicks";

function parseCards($: any): Post[] {
  const posts: Post[] = [];
  $("article").each((_: number, el: any) => {
    const node = $(el);
    const a = node.find("header > h2 > a").first();
    const title = cleanText(a.text());
    const link = absUrl(a.attr("href"), BASE_URL);
    if (!title || !link) return;
    const image =
      getImgSrc(node.find("header > a > img").first(), BASE_URL) ||
      getImgSrc(node.find("img").first(), BASE_URL);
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
    const cleanFilter = String(filter || "category/onlyfans").replace(/^\/+|\/+$/g, "");
    const p = Math.max(1, page || 1);
    const url = `${BASE_URL}/${cleanFilter}/page/${p}/`;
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
    const url = `${BASE_URL}/page/${p}/?s=${q}&id=5036`;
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
