import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Post, ProviderType } from "../../providers/types";

const BASE_URL = "https://www.porngrey.net";
const PROVIDER_NAME = "Porngrey";

function parseCards($: any): Post[] {
  const posts: Post[] = [];
  $("a.cards__item, a[href*='/video/']").each((_: number, el: any) => {
    const node = $(el);
    const href = node.attr("href") || "";
    if (!href.includes("/video/")) return;
    const link = absUrl(href, BASE_URL);
    const img = node.find("img").first();
    const title =
      cleanText(node.attr("title")) || cleanText(img.attr("alt"));
    if (!link || !title) return;
    const image = getImgSrc(img, BASE_URL);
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
    const path = String(filter || "/videos_5/");
    const normalized = path.endsWith("/") ? path : `${path}/`;
    const p = Math.max(1, page || 1);
    const url = p === 1 ? `${BASE_URL}${normalized}` : `${BASE_URL}${normalized}${p}/`;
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
    const url = `${BASE_URL}/search/?q=${q}&sort=watch&page=${p}`;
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
