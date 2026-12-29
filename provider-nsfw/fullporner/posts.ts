import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Post, ProviderContext } from "../../providers/types";

const BASE = "https://fullporner.com";
const PROVIDER = "FullPorner";

function parseCards($: any, pageUrl: string): Post[] {
  const posts: Post[] = [];
  $("div.video-block div.video-card").each((_: number, elem: any) => {
    const el = $(elem);
    const titleEl = el.find("div.video-card-body div.video-title a").first();
    const link = absUrl(titleEl.attr("href") || "", pageUrl);
    const title = cleanText(titleEl.text() || titleEl.attr("title") || "");
    if (!link || !title) return;
    const image = getImgSrc(el.find("div.video-card-image a img, img").first(), pageUrl);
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
    const normalized = path.endsWith("/") ? path : `${path}/`;
    const url = `${BASE}${normalized}${safePage}`;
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
    const q = searchQuery.trim().replace(/\s+/g, "+");
    if (!q) return [];
    const safePage = page > 0 ? page : 1;
    const url = `${BASE}/search?q=${encodeURIComponent(q).replace(/%2B/g, "+")}&p=${safePage}`;
    const html = await cxxxGetHtml(providerContext, url, { referer: `${BASE}/`, signal });
    const $ = providerContext.cheerio.load(html);
    return parseCards($, url);
  } catch (err) {
    throwProviderError(PROVIDER, "getSearchPosts", err);
  }
};
