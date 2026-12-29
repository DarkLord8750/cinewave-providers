import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Post, ProviderContext } from "../../providers/types";

export const BASE_URL = "https://sxyprn.com";

function parseSxyPrnCards($: any): Post[] {
  const posts: Post[] = [];
  $("div.main_content div.post_el_small").each((_: number, elem: any) => {
    const el = $(elem);
    const title = cleanText(el.find("div.post_text").first().text());
    const link = absUrl(el.find("a.js-pop").first().attr("href"), BASE_URL);
    if (!title || !link) return;
    const image = getImgSrc(
      el.find("div.vid_container div.post_vid_thumb img").first(),
      BASE_URL,
    );
    posts.push({ title, link, image, aspectRatio: 16 / 9, type: "movie" });
  });
  return dedupeCxxxPosts(posts);
}

export const getPosts = async ({
  filter = `${BASE_URL}/new.html?page=`,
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
    let url: string;
    if (filter.includes("page=")) {
      url = `${filter}${(safePage - 1) * 30}`;
    } else if (filter.includes("/blog/")) {
      url = filter.replace(".html", `${(safePage - 1) * 20}.html`);
    } else {
      url = filter.replace(".html", `.html/${(safePage - 1) * 30}`);
    }
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    return parseSxyPrnCards(providerContext.cheerio.load(html));
  } catch (err) {
    throwProviderError("SxyPrn", "posts", err);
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
    const offset = (safePage - 1) * 30;
    const url = `${BASE_URL}/search/${encodeURIComponent(q)}.html?page=${offset}`;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    return parseSxyPrnCards(providerContext.cheerio.load(html));
  } catch (err) {
    throwProviderError("SxyPrn", "search posts", err);
  }
};
