import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Post, ProviderType } from "../../providers/types";

const BASE_URL = "https://mangoporn.net";
const PROVIDER_NAME = "Mangoporn";

export const getPosts = async function ({
  filter,
  page,
  signal,
  providerContext,
}: Parameters<ProviderType["GetHomePosts"]>[0]): Promise<Post[]> {
  try {
    const cleanFilter = String(filter || "genres/porn-movies").replace(/^\/+|\/+$/g, "");
    const p = Math.max(1, page || 1);
    const url = `${BASE_URL}/${cleanFilter}/page/${p}`;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    const $ = providerContext.cheerio.load(html);
    const posts: Post[] = [];
    $("div.items > article").each((_: number, el: any) => {
      const node = $(el);
      const title = cleanText(node.find("div h3").first().text());
      const link = absUrl(node.find("div h3 a").first().attr("href"), BASE_URL);
      if (!title || !link) return;
      const img = node.find("div.poster > img").first();
      const wpfc = img.attr("data-wpfc-original-src") || "";
      const image =
        (wpfc && /\.(?:jpe?g|png|webp)/i.test(wpfc) ? absUrl(wpfc, BASE_URL) : "") ||
        getImgSrc(img, BASE_URL);
      posts.push({ title, link, image });
    });
    return dedupeCxxxPosts(posts);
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
    const url = `${BASE_URL}/page/${p}/?s=${q}`;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    const $ = providerContext.cheerio.load(html);
    const posts: Post[] = [];
    $("article").each((_: number, el: any) => {
      const node = $(el);
      const title = cleanText(node.find("div.details a").first().text());
      const link = absUrl(node.find("div.image a").first().attr("href"), BASE_URL);
      if (!title || !link) return;
      const image = getImgSrc(node.find("div.image img").first(), BASE_URL);
      posts.push({ title, link, image });
    });
    return dedupeCxxxPosts(posts);
  } catch (err) {
    throwProviderError(PROVIDER_NAME, "getSearchPosts", err);
  }
};
