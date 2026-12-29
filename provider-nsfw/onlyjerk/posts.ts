import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Post, ProviderType } from "../../providers/types";

const BASE_URL = "https://onlyjerk.net";
const PROVIDER_NAME = "Onlyjerk";

function parseCards($: any): Post[] {
  const posts: Post[] = [];
  $("div.tdb-block-inner > div.td-cpt-post").each((_: number, el: any) => {
    const node = $(el);
    const a = node.find("a[href]").first();
    const title = cleanText(a.attr("title")) || cleanText(a.text());
    const link = absUrl(a.attr("href"), BASE_URL);
    if (!title || !link) return;
    const style = node.find("a > span").first().attr("style") || "";
    const m = /url\(['"]?(.*?)['"]?\)/i.exec(style);
    const image = (m ? absUrl(m[1], BASE_URL) : "") || getImgSrc(node.find("img").first(), BASE_URL);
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
    const path = String(filter || "/videos").replace(/\/+$/, "");
    const p = Math.max(1, page || 1);
    const url = `${BASE_URL}${path.startsWith("/") ? path : `/${path}`}/page/${p}/`;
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
