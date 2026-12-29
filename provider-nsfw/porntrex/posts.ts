import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Post, ProviderContext } from "../../providers/types";

const BASE = "https://www.porntrex.com";
const PROVIDER = "Porntrex";

function parseCards($: any, pageUrl: string): Post[] {
  const posts: Post[] = [];
  $("div.video-list div.video-item").each((_: number, elem: any) => {
    const el = $(elem);
    const linkEl = el.find("p.inf a").first();
    const link = absUrl(linkEl.attr("href") || el.find("a.thumb").first().attr("href") || "", pageUrl);
    const title = cleanText(linkEl.text() || linkEl.attr("title") || "");
    if (!link || !title) return;
    const image = getImgSrc(el.find("a.thumb img.cover, img").first(), pageUrl);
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
    const cleanFilter = filter.replace(/^\/+/, "");
    const url = cleanFilter.includes("mode=async")
      ? `${BASE}/${cleanFilter}${safePage}`
      : safePage <= 1
        ? `${BASE}/${cleanFilter.replace(/\/+$/, "")}/`
        : `${BASE}/${cleanFilter.replace(/\/+$/, "")}/${safePage}/`;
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
    const q = searchQuery.trim().replace(/\s+/g, "-");
    if (!q) return [];
    const safePage = page > 0 ? page : 1;
    const slug = encodeURIComponent(q);
    const url = safePage <= 1 ? `${BASE}/search/${slug}/` : `${BASE}/search/${slug}/${safePage}/`;
    const html = await cxxxGetHtml(providerContext, url, { referer: `${BASE}/`, signal });
    const $ = providerContext.cheerio.load(html);
    return parseCards($, url);
  } catch (err) {
    throwProviderError(PROVIDER, "getSearchPosts", err);
  }
};
