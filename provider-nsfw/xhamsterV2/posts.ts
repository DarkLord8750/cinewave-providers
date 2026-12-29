import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
  parseJsonSafe,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Post, ProviderContext } from "../../providers/types";

const BASE = "https://vi.xhspot.com";
const PROVIDER = "xHamster V2";

export function parseXhamsterInitials($: any): any | null {
  const raw = $("script#initials-script").html() || "";
  if (!raw) return null;
  const cleaned = raw.trim().replace(/^window\.initials\s*=\s*/, "").replace(/;\s*$/, "");
  return parseJsonSafe<any>(cleaned);
}

function parseHtmlFallback($: any, pageUrl: string): Post[] {
  const posts: Post[] = [];
  $("div.mobile-video-thumb, div.thumb-list__item").each((_: number, elem: any) => {
    const el = $(elem);
    const titleEl = el.find("a.mobile-video-thumb__name, a.video-thumb-info__name").first();
    const imgEl = el.find("a.thumb-image-container img, img").first();
    const link = absUrl(
      titleEl.attr("href") || el.find("a.thumb-image-container, a[href*='/videos/']").first().attr("href") || "",
      pageUrl,
    );
    const title = cleanText(titleEl.text() || imgEl.attr("alt") || "");
    if (!link || !title) return;
    posts.push({ title, link, image: getImgSrc(imgEl, pageUrl) });
  });
  return dedupeCxxxPosts(posts);
}

function parseThumbsFromJson(list: any, pageUrl: string): Post[] {
  if (!Array.isArray(list)) return [];
  const posts: Post[] = [];
  for (const item of list) {
    const title = cleanText(item?.title);
    const link = absUrl(item?.pageURL, pageUrl);
    if (!title || !link) continue;
    const image = absUrl(item?.thumbURL || item?.thumbBig || "", pageUrl);
    posts.push({ title, link, image });
  }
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
    const section = filter.replace(/^\/+|\/+$/g, "");
    const url = !section
      ? safePage <= 1
        ? `${BASE}/`
        : `${BASE}/${safePage}`
      : safePage <= 1
        ? `${BASE}/${section}`
        : `${BASE}/${section}/${safePage}`;
    const html = await cxxxGetHtml(providerContext, url, { referer: `${BASE}/`, signal });
    const $ = providerContext.cheerio.load(html);
    const initials = parseXhamsterInitials($);
    const jsonPosts = parseThumbsFromJson(initials?.layoutPage?.videoListProps?.videoThumbProps, url);
    if (jsonPosts.length > 0) return jsonPosts;
    return parseHtmlFallback($, url);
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
    const url = safePage <= 1 ? `${BASE}/search/${q}` : `${BASE}/search/${q}?page=${safePage}`;
    const html = await cxxxGetHtml(providerContext, url, { referer: `${BASE}/`, signal });
    const $ = providerContext.cheerio.load(html);
    const initials = parseXhamsterInitials($);
    const jsonPosts = parseThumbsFromJson(initials?.searchResult?.videoThumbProps, url);
    if (jsonPosts.length > 0) return jsonPosts;
    return parseHtmlFallback($, url);
  } catch (err) {
    throwProviderError(PROVIDER, "getSearchPosts", err);
  }
};
