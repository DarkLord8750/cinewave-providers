import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
  parseJsonSafe,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Post, ProviderContext } from "../../providers/types";

export const BASE_URL = "https://javhd.today";

export function parseJavHdCards($: any, selector = "div.video"): Post[] {
  const posts: Post[] = [];
  $(selector).each((_: number, elem: any) => {
    const el = $(elem);
    const a = el.find(".thumbnail, a[href*='/video/'], a").first();
    const link = absUrl(a.attr("href"), BASE_URL);
    if (!link) return;
    const title = cleanText(
      el.find(".video-title, h3, h2").first().text() || a.attr("title"),
    );
    if (!title) return;
    const img = el.find(".video-thumb img, img").first();
    const image = getImgSrc(img, BASE_URL);
    posts.push({ title, link, image, type: "movie" });
  });
  return dedupeCxxxPosts(posts);
}

function parseAjaxHtml(raw: string, cheerio: any): Post[] {
  const parsed = parseJsonSafe<{ html?: string }>(raw);
  const html = parsed?.html || (raw.includes("div") ? raw : "");
  if (!html) return [];
  return parseJavHdCards(cheerio.load(html));
}

export const getPosts = async ({
  filter = "/releaseday/",
  page = 1,
  signal,
  providerContext,
}: {
  filter?: string;
  page?: number;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> => {
  try {
    const safePage = Number.isFinite(page) && page > 0 ? Math.floor(page) : 1;
    const path = filter.startsWith("/") ? filter : `/${filter}`;
    let url: string;
    if (
      path === "/jav-sub/" ||
      path === "/uncensored-jav/" ||
      path === "/reducing-mosaic/" ||
      path === "/amateur/"
    ) {
      url =
        safePage === 1
          ? `${BASE_URL}${path}?ajax=1`
          : `${BASE_URL}${path}recent/${safePage}?ajax=1`;
    } else if (path === "/jav-sub/popular/year/") {
      url =
        safePage === 1
          ? `${BASE_URL}${path}?ajax=1`
          : `${BASE_URL}${path}${safePage}?ajax=1`;
    } else {
      url = `${BASE_URL}${path}?ajax=browse_videos&page=${safePage}`;
    }

    const raw = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    return parseAjaxHtml(raw, providerContext.cheerio);
  } catch (err) {
    throwProviderError("JAVHd", "posts", err);
  }
};

export const getSearchPosts = async ({
  searchQuery,
  page = 1,
  signal,
  providerContext,
}: {
  searchQuery: string;
  page?: number;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> => {
  try {
    const q = String(searchQuery || "").trim().replace(/\s+/g, "+");
    if (!q) return [];
    const safePage = Number.isFinite(page) && page > 0 ? Math.floor(page) : 1;
    const url = `${BASE_URL}/search/video/?s=${q}&page=${safePage}&ajax=1`;
    const raw = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    return parseAjaxHtml(raw, providerContext.cheerio);
  } catch (err) {
    throwProviderError("JAVHd", "search posts", err);
  }
};
