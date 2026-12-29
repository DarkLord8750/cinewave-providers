import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Post, ProviderContext } from "../../providers/types";

const BASE = "https://missav.ws";
const PROVIDER = "MissAV V2";

function parseCards($: any, pageUrl: string): Post[] {
  const posts: Post[] = [];
  $(".thumbnail").each((_: number, elem: any) => {
    const el = $(elem);
    const linkEl = el.find(".text-secondary").first();
    const rawHref = linkEl.attr("href") || el.find("a[href]").first().attr("href") || "";
    const link = absUrl(rawHref, pageUrl);
    if (!link) return;
    const status = cleanText(el.find(".bg-blue-800").first().text());
    const baseTitle = cleanText(linkEl.text() || linkEl.attr("title") || "");
    const title = status && baseTitle ? `[${status}] ${baseTitle}` : baseTitle;
    if (!title) return;
    const imgEl = el.find(".w-full").first().length ? el.find(".w-full").first() : el.find("img").first();
    const image = getImgSrc(imgEl, pageUrl);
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
    const safePage = page > 0 ? page : 1;
    const path = filter.startsWith("/") ? filter : `/${filter}`;
    const url = `${BASE}${path}${path.includes("?") ? "&" : "?"}page=${safePage}`;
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
    const safePage = page > 0 ? page : 1;
    const q = encodeURIComponent(searchQuery.trim());
    if (!q) return [];
    const url = `${BASE}/en/search/${q}?page=${safePage}`;
    const html = await cxxxGetHtml(providerContext, url, { referer: `${BASE}/`, signal });
    const $ = providerContext.cheerio.load(html);
    return parseCards($, url);
  } catch (err) {
    throwProviderError(PROVIDER, "getSearchPosts", err);
  }
};
