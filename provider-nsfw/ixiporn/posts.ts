import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Post, ProviderContext } from "../../providers/types";
import { BASE_URL } from "./catalog";

function parsePosts(cheerio: ProviderContext["cheerio"], html: string, url: string): Post[] {
  const $ = cheerio.load(html);
  const posts: Post[] = [];
  $("div.video-block").each((_: number, elem: any) => {
    const el = $(elem);
    const anchor = el.find("a.infos").first();
    const link = absUrl(anchor.attr("href"), url);
    const title = cleanText(anchor.attr("title") || anchor.find("span.title").first().text());
    if (!link || !title) return;
    const image = getImgSrc(el.find("a.thumb img").first(), url);
    posts.push({ title, link, image });
  });
  return dedupeCxxxPosts(posts);
}

export const getPosts = async function ({
  filter,
  page = 1,
  signal,
  providerContext,
}: {
  filter: string;
  page?: number;
  filters?: Record<string, unknown>;
  providerValue?: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  try {
    const qs = String(filter || "filter=latest").replace(/^\?+/, "");
    const p = Math.max(1, page || 1);
    const url = p <= 1 ? `${BASE_URL}/?${qs}` : `${BASE_URL}/page/${p}/?${qs}`;
    const html = await cxxxGetHtml(providerContext, url, { referer: `${BASE_URL}/`, signal });
    return parsePosts(providerContext.cheerio, html, url);
  } catch (err) {
    throwProviderError("ixiporn", "getPosts", err);
  }
};

export const getSearchPosts = async function ({
  searchQuery,
  page = 1,
  signal,
  providerContext,
}: {
  searchQuery: string;
  page?: number;
  providerValue?: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  try {
    const q = String(searchQuery || "").trim();
    if (!q) return [];
    const p = Math.max(1, page || 1);
    const qs = `s=${encodeURIComponent(q)}`;
    const url = p <= 1 ? `${BASE_URL}/?${qs}` : `${BASE_URL}/page/${p}/?${qs}`;
    const html = await cxxxGetHtml(providerContext, url, { referer: `${BASE_URL}/`, signal });
    return parsePosts(providerContext.cheerio, html, url);
  } catch (err) {
    throwProviderError("ixiporn", "getSearchPosts", err);
  }
};
