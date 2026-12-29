import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Post, ProviderContext } from "../../providers/types";

const BASE = "https://spankbang.com";
const COOKIE =
  "age_pass=1; cookie_consent_required=0; show_cookie_consent_modal=0; av=simple:True:True; backend_version=main; media_layout=four-col; coc=IN; country=US";
const PROVIDER = "SpankBang";

function cleanSpankTitle(raw: string): string {
  return cleanText(raw)
    .replace(/^Watch\s+/i, "")
    .split(" - SpankBang")[0]
    .split(" - Free Porn")[0]
    .trim();
}

function parseCard(el: any, pageUrl: string): Post | null {
  const isVideoAnchor =
    el.is && el.is("a") && /\/(video|play)\//i.test(el.attr("href") || "");
  const linkEl = isVideoAnchor
    ? el
    : el.find("a.thumb, a[href*='/video/'], a[href*='/play/']").first();
  const rawHref = linkEl.attr("href") || "";
  if (!/\/(video|play)\//i.test(rawHref)) return null;
  const link = absUrl(rawHref, pageUrl);
  if (!link) return null;

  const imgEl = el.find("a.thumb img, img").first();
  const rawTitle =
    el.find("a.thumb > picture > img").attr("alt") ||
    imgEl.attr("alt") ||
    el.find("a.n, .n, .v-title, .title, h1, h2, h3, h4").first().text() ||
    linkEl.attr("title") ||
    el.find("a[title]").first().attr("title") ||
    linkEl.text() ||
    "";
  const title = cleanSpankTitle(rawTitle);
  if (!title) return null;
  const image = getImgSrc(imgEl, pageUrl);
  return { title, link, image };
}

function parseVideos($: any, pageUrl: string): Post[] {
  const posts: Post[] = [];
  const primary = $("div[data-testid=video-item]").filter((_: number, elem: any) => {
    const parents = $(elem).parents();
    return !parents.is(".js-forced-layout, [data-testid='header-video-dropdown'], header, nav");
  });

  primary.each((_: number, elem: any) => {
    const p = parseCard($(elem), pageUrl);
    if (p) posts.push(p);
  });
  if (posts.length > 0) return dedupeCxxxPosts(posts);

  $("div.video-item, div.video_item, div[data-id], div.video-rotate, .video-list > div, .video-list-with-ads > div, article").each(
    (_: number, elem: any) => {
      const p = parseCard($(elem), pageUrl);
      if (p) posts.push(p);
    },
  );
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
    const url = section.startsWith("s/")
      ? `${BASE}/${section}/${safePage}/?o=all`
      : safePage <= 1
        ? `${BASE}/${section}/`
        : `${BASE}/${section}/${safePage}/`;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE}/`,
      cookie: COOKIE,
      signal,
    });
    const $ = providerContext.cheerio.load(html);
    return parseVideos($, url);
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
    const url = `${BASE}/s/${encodeURIComponent(q).replace(/%2B/g, "+")}/${safePage}/?o=all`;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE}/`,
      cookie: COOKIE,
      signal,
    });
    const $ = providerContext.cheerio.load(html);
    return parseVideos($, url);
  } catch (err) {
    throwProviderError(PROVIDER, "getSearchPosts", err);
  }
};
