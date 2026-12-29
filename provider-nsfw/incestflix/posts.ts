import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Post, ProviderType } from "../../providers/types";

const BASE_URL = "https://incestflix.com.co";
const PROVIDER_NAME = "IncestFlix";

function parseCards($: any): Post[] {
  const posts: Post[] = [];
  $("a.video").each((_: number, el: any) => {
    const node = $(el);
    const link = absUrl(node.attr("href"), BASE_URL);
    if (!link || !link.startsWith(BASE_URL)) return;
    const title =
      cleanText(node.find("h2.vtitle").first().text()) ||
      cleanText(node.attr("title"));
    if (!title) return;
    const style = node.attr("style") || "";
    const m = /url\(['"]?(.*?)['"]?\)/i.exec(style);
    const image = m ? absUrl(m[1], BASE_URL) : "";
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
    const cleanFilter = String(filter || "").replace(/^\/+|\/+$/g, "");
    const base = cleanFilter ? `${BASE_URL}/${cleanFilter}` : BASE_URL;
    const p = Math.max(1, page || 1);
    const url = p <= 1 ? `${base}/` : `${base}/page/${p}/`;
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
