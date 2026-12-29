import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Post, ProviderContext } from "../../providers/types";
import { BASE_URL } from "./catalog";

export function unwrapNextImage(raw: string | undefined, base: string): string {
  const src = String(raw || "").trim();
  if (!src) return "";
  if (src.includes("/_next/image")) {
    const m = /[?&]url=([^&]+)/.exec(src);
    if (m) {
      try {
        const decoded = decodeURIComponent(m[1]);
        if (/^https?:\/\//i.test(decoded)) return decoded;
      } catch {
        // Ignore malformed encoded URL.
      }
    }
  }
  return absUrl(src, base);
}

function parseCards(cheerio: ProviderContext["cheerio"], html: string, url: string): Post[] {
  const $ = cheerio.load(html);
  const posts: Post[] = [];
  $("a.transform.overflow-hidden").each((_: number, elem: any) => {
    const el = $(elem);
    const href = String(el.attr("href") || "").trim();
    if (!href.includes("/post/")) return;
    const link = absUrl(href, url);
    if (!link) return;

    let featured = el.find("img").filter((_: number, img: any) => Boolean(cleanText($(img).attr("alt")))).first();
    if (!featured.length) featured = el.find("img").first();

    const alt = cleanText(featured.attr("alt")).replace(/^Featured image for\s*/i, "").trim();
    const slugPart = href.replace(/\/+$/, "").split("/").pop() || "";
    const slugTitle = slugPart.includes("-")
      ? slugPart.slice(0, slugPart.lastIndexOf("-")).replace(/-/g, " ").trim() || slugPart.replace(/-/g, " ").trim()
      : slugPart.replace(/-/g, " ").trim();
    const title = alt || slugTitle;
    if (!title) return;

    const image = unwrapNextImage(featured.attr("src") || featured.attr("data-src"), url);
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
    const cleanFilter = String(filter || "").replace(/^\/+|\/+$/g, "");
    const p = Math.max(1, page || 1);
    if (cleanFilter === "feed" && p > 1) return [];
    const url = !cleanFilter
      ? p <= 1
        ? `${BASE_URL}/`
        : `${BASE_URL}/page/${p}`
      : cleanFilter === "explore"
        ? `${BASE_URL}/explore/${p}`
        : cleanFilter === "feed"
          ? `${BASE_URL}/feed`
          : `${BASE_URL}/${cleanFilter}`;
    const html = await cxxxGetHtml(providerContext, url, { referer: `${BASE_URL}/`, signal });
    return parseCards(providerContext.cheerio, html, url);
  } catch (err) {
    throwProviderError("Desihub", "getPosts", err);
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
    const encoded = encodeURIComponent(q);
    const p = Math.max(1, page || 1);
    const url = p <= 1 ? `${BASE_URL}/x/${encoded}` : `${BASE_URL}/x/${encoded}/${p}`;
    const html = await cxxxGetHtml(providerContext, url, { referer: `${BASE_URL}/`, signal });
    return parseCards(providerContext.cheerio, html, url);
  } catch (err) {
    throwProviderError("Desihub", "getSearchPosts", err);
  }
};
