import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Post, ProviderContext } from "../../providers/types";

const BASE = "https://hqporner.com";
const PROVIDER = "HQPorner";

function titleCase(str: string): string {
  return cleanText(str)
    .split(" ")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

function parseCards($: any, pageUrl: string): Post[] {
  const posts: Post[] = [];
  $("div.box.page-content div.row section").each((_: number, elem: any) => {
    const el = $(elem);
    const a = el.find("h3 a").first();
    const link = absUrl(a.attr("href") || "", pageUrl);
    if (!link) return;
    const title = titleCase(a.text() || "");
    if (!title) return;
    const image = getImgSrc(el.find("img").first(), pageUrl);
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
    const path = filter.replace(/\/+$/, "");
    const url = safePage <= 1 ? `${BASE}${path}` : `${BASE}${path}/${safePage}`;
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
    const url = `${BASE}/?q=${q}&p=${safePage}`;
    const html = await cxxxGetHtml(providerContext, url, { referer: `${BASE}/`, signal });
    const $ = providerContext.cheerio.load(html);
    return parseCards($, url);
  } catch (err) {
    throwProviderError(PROVIDER, "getSearchPosts", err);
  }
};
