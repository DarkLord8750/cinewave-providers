import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  cxxxGetJson,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Post, ProviderContext } from "../../providers/types";

const BASE = "https://www.eporner.com";
const PROVIDER = "Eporner V2";

function parseHtmlCards($: any, pageUrl: string): Post[] {
  const posts: Post[] = [];
  $("div.mb").each((_: number, elem: any) => {
    const el = $(elem);
    const linkEl = el.find("div.mbcontent a, div.mbunder p.mbtit a, a[href*='/video-']").first();
    const link = absUrl(linkEl.attr("href") || "", pageUrl);
    if (!link) return;
    const title = cleanText(el.find("div.mbunder p.mbtit a").first().text() || linkEl.attr("title") || "");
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
    const section = filter.replace(/^\/+|\/+$/g, "");
    const url = !section
      ? safePage <= 1
        ? `${BASE}/`
        : `${BASE}/${safePage}/`
      : safePage <= 1
        ? `${BASE}/${section}/`
        : `${BASE}/${section}/${safePage}/`;
    const html = await cxxxGetHtml(providerContext, url, { referer: `${BASE}/`, signal });
    const $ = providerContext.cheerio.load(html);
    return parseHtmlCards($, url);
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
    const q = searchQuery.trim();
    if (!q) return [];
    const safePage = page > 0 ? page : 1;
    const apiUrl = `${BASE}/api/v2/video/search?query=${encodeURIComponent(q)}&per_page=30&page=${safePage}&thumbsize=big&gay=0&lq=1&format=json`;
    try {
      const json = await cxxxGetJson<any>(providerContext, apiUrl, { referer: `${BASE}/`, signal });
      const videos = Array.isArray(json?.videos) ? json.videos : [];
      if (videos.length > 0) {
        const posts: Post[] = [];
        for (const v of videos) {
          const link = absUrl(v?.url, `${BASE}/`);
          const title = cleanText(v?.title);
          if (!link || !title) continue;
          const rawThumb =
            v?.default_thumb?.src ||
            (Array.isArray(v?.thumbs) ? v.thumbs[0]?.src : "") ||
            "";
          posts.push({ title, link, image: absUrl(rawThumb, `${BASE}/`) });
        }
        if (posts.length > 0) return dedupeCxxxPosts(posts);
      }
    } catch {
      // Fall back to HTML search.
    }

    const slug = q.replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    if (!slug) return [];
    const htmlUrl = `${BASE}/search/${slug}/${safePage}/`;
    const html = await cxxxGetHtml(providerContext, htmlUrl, { referer: `${BASE}/`, signal });
    const $ = providerContext.cheerio.load(html);
    return parseHtmlCards($, htmlUrl);
  } catch (err) {
    throwProviderError(PROVIDER, "getSearchPosts", err);
  }
};
