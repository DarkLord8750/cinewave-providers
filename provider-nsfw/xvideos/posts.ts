import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Post, ProviderContext } from "../../providers/types";

const BASE = "https://www.xvv1deos.com";
const PROVIDER = "xVideos";

function cleanXvideosHref(rawHref: string): string {
  const m = /^(\/video\.[^/]+)\/[^/]+\/[^/]+\/(.+)$/i.exec(rawHref);
  return m ? `${m[1]}/${m[2]}` : rawHref;
}

function parseCards($: any, pageUrl: string): Post[] {
  const posts: Post[] = [];
  $("div.mozaique div.thumb-block").each((_: number, elem: any) => {
    const el = $(elem);
    const titleEl = el.find("p.title a").first();
    const rawHref = titleEl.attr("href") || el.find("div.thumb a[href]").first().attr("href") || "";
    if (!rawHref) return;
    const link = absUrl(cleanXvideosHref(rawHref), pageUrl);
    if (!link) return;
    const title = cleanText(titleEl.attr("title") || titleEl.text() || "");
    if (!title) return;
    const imgEl = el.find("div.thumb a img").first();
    const rawDataSrc = imgEl.attr("data-src") || "";
    const rawSrc = imgEl.attr("src") || "";
    const chosen =
      rawDataSrc && !rawDataSrc.includes("lightbox-blank.gif")
        ? rawDataSrc
        : rawSrc && !rawSrc.includes("lightbox-blank.gif")
          ? rawSrc
          : "";
    const image = chosen ? absUrl(chosen, pageUrl) : getImgSrc(imgEl, pageUrl);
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
    const url =
      path === "/new"
        ? safePage <= 1
          ? `${BASE}/`
          : `${BASE}/new/${safePage - 1}`
        : safePage <= 1
          ? `${BASE}${path}`
          : `${BASE}${path}/${safePage - 1}`;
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
    const url = safePage <= 1 ? `${BASE}/?k=${q}` : `${BASE}/?k=${q}&p=${safePage - 1}`;
    const html = await cxxxGetHtml(providerContext, url, { referer: `${BASE}/`, signal });
    const $ = providerContext.cheerio.load(html);
    return parseCards($, url);
  } catch (err) {
    throwProviderError(PROVIDER, "getSearchPosts", err);
  }
};
