import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Post, ProviderContext } from "../../providers/types";

const BASE = "https://pornone.com";
const PROVIDER = "PornOne";

function parseCards($: any, pageUrl: string): Post[] {
  const posts: Post[] = [];
  $(".popbop.vidLinkFX").each((_: number, elem: any) => {
    const el = $(elem);
    const title = cleanText(el.find(".videotitle").first().text());
    const link = absUrl(el.attr("href") || "", pageUrl);
    if (!title || !link) return;
    const image = getImgSrc(el.find(".imgvideo, img").first(), pageUrl);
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
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE}/`,
      timeout: 30000,
      signal,
    });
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
    const url = `${BASE}/search?q=${q}&page=${safePage}`;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE}/`,
      timeout: 30000,
      signal,
    });
    const $ = providerContext.cheerio.load(html);
    return parseCards($, url);
  } catch (err) {
    throwProviderError(PROVIDER, "getSearchPosts", err);
  }
};
