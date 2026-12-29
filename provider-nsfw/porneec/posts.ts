import {
  absUrl,
  cleanText,
  cxxxGet,
  dedupeCxxxPosts,
  getImgSrc,
  isCloudflareBlock,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Post, ProviderType } from "../../providers/types";

const BASE_URL = "https://porneec.com";
const PROVIDER_NAME = "Porneec";

function looksLikePage(html: string): boolean {
  return (
    /<html/i.test(html) &&
    (html.includes("thumb-block") ||
      html.includes("player-x.php") ||
      html.includes("wp-content") ||
      /<iframe/i.test(html))
  );
}

function parseCards($: any): Post[] {
  const posts: Post[] = [];
  $("article.video-preview-item, article.thumb-block").each((_: number, el: any) => {
    const node = $(el);
    const a = node.find("a[href]").first();
    const rawHref = (a.attr("href") || "").trim();
    if (!rawHref || rawHref.includes("?s=") || rawHref.includes("/page/")) return;
    const link = absUrl(rawHref, BASE_URL);
    const title =
      cleanText(node.find(".title, h2").first().text()) ||
      cleanText(a.attr("title")) ||
      cleanText(node.find("img[alt]").first().attr("alt"));
    if (!link || !title) return;
    const image =
      absUrl(node.attr("data-main-thumb"), BASE_URL) ||
      getImgSrc(node.find("img").first(), BASE_URL);
    posts.push({ title, link, image });
  });
  return dedupeCxxxPosts(posts);
}

export const getPosts = async function ({
  page,
  signal,
  providerContext,
}: Parameters<ProviderType["GetHomePosts"]>[0]): Promise<Post[]> {
  try {
    const p = Math.max(1, page || 1);
    const url = p > 1 ? `${BASE_URL}/page/${p}/` : `${BASE_URL}/`;
    const res = await cxxxGet(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    if (!looksLikePage(res.text) && isCloudflareBlock(res.status, res.text)) {
      throw new Error("Cloudflare verification required for this source.");
    }
    if (res.status < 200 || res.status >= 400) {
      throw new Error(`HTTP ${res.status || "error"} loading ${BASE_URL}`);
    }
    const $ = providerContext.cheerio.load(res.text);
    return parseCards($);
  } catch (err) {
    throwProviderError(PROVIDER_NAME, "getPosts", err);
  }
};

export const getSearchPosts = async function ({
  searchQuery,
  page,
  signal,
  providerContext,
}: Parameters<ProviderType["GetSearchPosts"]>[0]): Promise<Post[]> {
  try {
    const q = encodeURIComponent(cleanText(searchQuery));
    if (!q) return [];
    const p = Math.max(1, page || 1);
    const url = p > 1 ? `${BASE_URL}/page/${p}/?s=${q}` : `${BASE_URL}/?s=${q}`;
    const res = await cxxxGet(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    if (!looksLikePage(res.text) && isCloudflareBlock(res.status, res.text)) {
      throw new Error("Cloudflare verification required for this source.");
    }
    if (res.status < 200 || res.status >= 400) {
      throw new Error(`HTTP ${res.status || "error"} loading ${BASE_URL}`);
    }
    const $ = providerContext.cheerio.load(res.text);
    return parseCards($);
  } catch (err) {
    throwProviderError(PROVIDER_NAME, "getSearchPosts", err);
  }
};
