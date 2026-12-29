import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Post, ProviderContext } from "../../providers/types";

const BASE = "https://www.pornhub.com";
const COOKIE = "hasVisited=1; accessAgeDisclaimerPH=1";
const PROVIDER = "Pornhub V2";

function parseCards($: any, pageUrl: string): Post[] {
  const posts: Post[] = [];
  const items = $("div.sectionWrapper div.wrap");
  const list = items.length > 0 ? items : $("li.pcVideoListItem div.wrap");
  list.each((_: number, elem: any) => {
    const el = $(elem);
    const titleEl = el.find("span.title a").first();
    const linkEl = el.find("a[href*='view_video.php']").first().length
      ? el.find("a[href*='view_video.php']").first()
      : el.find("a[href]").first();
    const link = absUrl(titleEl.attr("href") || linkEl.attr("href") || "", pageUrl);
    if (!link) return;
    const title = cleanText(titleEl.text() || titleEl.attr("title") || linkEl.attr("title") || "");
    if (!title) return;
    const imgEl = el.find("img").first();
    const image =
      getImgSrc(imgEl, pageUrl) ||
      absUrl(imgEl.attr("data-mediabook") || "", pageUrl);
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
    const url = `${BASE}${filter.startsWith("/") ? filter : `/${filter}`}${safePage}`;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE}/`,
      cookie: COOKIE,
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
    const url = `${BASE}/video/search?search=${q}&page=${safePage}`;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE}/`,
      cookie: COOKIE,
      signal,
    });
    const $ = providerContext.cheerio.load(html);
    return parseCards($, url);
  } catch (err) {
    throwProviderError(PROVIDER, "getSearchPosts", err);
  }
};
