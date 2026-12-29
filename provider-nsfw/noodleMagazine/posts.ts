import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Post, ProviderContext } from "../../providers/types";

const BASE = "https://tyler-brown.com";
const PROVIDER = "NoodleMagazine";

function parseCards($: any, pageUrl: string): Post[] {
  const posts: Post[] = [];
  $("div.item").each((_: number, elem: any) => {
    const el = $(elem);
    const a = el.find("a[href]").first();
    const link = absUrl(a.attr("href") || "", pageUrl);
    const title = cleanText(el.find("a div.i_info div.title, .title").first().text());
    if (!link || !title) return;
    const image = getImgSrc(el.find("a div.i_img img, img").first(), pageUrl);
    posts.push({ title, link, image });
  });
  return dedupeCxxxPosts(posts);
}

export const getPosts = async function ({
  filter,
  page,
  signal,
  providerContext,
}: {
  filter: string;
  page: number;
  filters?: Record<string, unknown>;
  providerValue: string;
  signal: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  try {
    const curPage = Math.max(0, (page > 0 ? page : 1) - 1);
    const url = `${BASE}/video/${filter.replace(/^\/+|\/+$/g, "")}?p=${curPage}`;
    const html = await cxxxGetHtml(providerContext, url, { referer: `${BASE}/`, signal });
    const $ = providerContext.cheerio.load(html);
    return parseCards($, url);
  } catch (err) {
    throwProviderError(PROVIDER, "getPosts", err);
  }
};

export const getSearchPosts = async function ({
  searchQuery,
  page,
  signal,
  providerContext,
}: {
  searchQuery: string;
  page: number;
  providerValue: string;
  signal: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  try {
    const q = encodeURIComponent(searchQuery.trim());
    if (!q) return [];
    const curPage = Math.max(0, (page > 0 ? page : 1) - 1);
    const url = `${BASE}/video/${q}?p=${curPage}`;
    const html = await cxxxGetHtml(providerContext, url, { referer: `${BASE}/`, signal });
    const $ = providerContext.cheerio.load(html);
    return parseCards($, url);
  } catch (err) {
    throwProviderError(PROVIDER, "getSearchPosts", err);
  }
};
