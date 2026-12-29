import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Post, ProviderContext } from "../../providers/types";

const BASE = "https://www.txnhh.com";
const PROVIDER = "XNXX";

function cleanXnxxHref(rawHref: string): string {
  const thumbNum = /^(\/video-[^/]+)\/\d+\/THUMBNUM\/(.+)$/i.exec(rawHref);
  if (thumbNum) return `${thumbNum[1]}/${thumbNum[2]}`;
  const numeric = /^(\/video-[^/]+)\/\d+\/\d+\/(.+)$/i.exec(rawHref);
  if (numeric) return `${numeric[1]}/${numeric[2]}`;
  return rawHref;
}

function parseCards($: any, pageUrl: string): Post[] {
  const posts: Post[] = [];
  $("div.mozaique div.thumb-block").each((_: number, elem: any) => {
    const el = $(elem);
    const titleEl = el.find(".thumb-under p a").first();
    const rawHref = titleEl.attr("href") || el.find(".thumb a[href]").first().attr("href") || "";
    if (!rawHref) return;
    const link = absUrl(cleanXnxxHref(rawHref), pageUrl);
    if (!link) return;
    const title = cleanText(titleEl.attr("title") || titleEl.text() || "");
    if (!title) return;
    const image = getImgSrc(el.find(".thumb img").first(), pageUrl);
    const tag = cleanText(el.find(".thumb-under p.metadata span.video-hd").first().text());
    posts.push({ title, link, image, ...(tag ? { tag } : {}) });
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
    const path = filter.replace(/\/+$/, "");
    const url = safePage <= 1 ? `${BASE}${path}` : `${BASE}${path}/${safePage - 1}`;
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
    const safePage = page > 0 ? page : 1;
    const url = safePage <= 1 ? `${BASE}/search/${q}` : `${BASE}/search/${q}/${safePage - 1}`;
    const html = await cxxxGetHtml(providerContext, url, { referer: `${BASE}/`, signal });
    const $ = providerContext.cheerio.load(html);
    return parseCards($, url);
  } catch (err) {
    throwProviderError(PROVIDER, "getSearchPosts", err);
  }
};
