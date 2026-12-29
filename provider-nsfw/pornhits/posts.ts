import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Post, ProviderContext } from "../../providers/types";

const BASE = "https://www.pornhits.com";
const PROVIDER = "PornHits";

function parseCards($: any, pageUrl: string): Post[] {
  const posts: Post[] = [];
  $("article.item").each((_: number, elem: any) => {
    const el = $(elem);
    const title = cleanText(el.find("div.item-info h2.title").first().text());
    const link = absUrl(el.find("a[href]").first().attr("href") || "", pageUrl);
    if (!title || !link) return;
    const image = getImgSrc(el.find("a div.img img, img").first(), pageUrl);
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
    const path = filter.replace("%d", String(safePage));
    const url = `${BASE}${path.startsWith("/") ? path : `/${path}`}`;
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
    const url = `${BASE}/videos.php?p=${safePage}&q=${encodeURIComponent(q).replace(/%2B/g, "+")}`;
    const html = await cxxxGetHtml(providerContext, url, { referer: `${BASE}/`, signal });
    const $ = providerContext.cheerio.load(html);
    return parseCards($, url);
  } catch (err) {
    throwProviderError(PROVIDER, "getSearchPosts", err);
  }
};
