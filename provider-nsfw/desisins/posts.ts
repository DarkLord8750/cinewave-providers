import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  cxxxPost,
  dedupeCxxxPosts,
  getImgSrc,
  isCloudflareBlock,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Post, ProviderContext } from "../../providers/types";
import { BASE_URL, SHORTS_URL } from "./catalog";

function parsePosts(cheerio: ProviderContext["cheerio"], html: string, baseUrl: string): Post[] {
  const $ = cheerio.load(html);
  const posts: Post[] = [];
  $("div.home_post_cont").each((_: number, elem: any) => {
    const el = $(elem);
    const a = el.find("h3 > a").first();
    const link = absUrl(a.attr("href"), baseUrl);
    const title = cleanText(a.text());
    if (!link || !title) return;
    const image = getImgSrc(el.find("img").first(), baseUrl);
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
    const raw = String(filter || "4").trim();
    const isShorts = raw.startsWith("shorts:");
    const baseUrl = isShorts ? SHORTS_URL : BASE_URL;
    const catId = isShorts ? raw.split(":")[1] || "-1" : raw;
    const currentPosts = Math.max(0, (Math.max(1, page || 1) - 1) * 12);
    const body = `action=grid_ajax_load_more&cat_id=${encodeURIComponent(catId)}&current_posts=${currentPosts}&type=`;
    const res = await cxxxPost(providerContext, `${baseUrl}/wp-admin/admin-ajax.php`, body, {
      referer: `${baseUrl}/`,
      headers: {
        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        "X-Requested-With": "XMLHttpRequest",
      },
      signal,
    });
    if (isCloudflareBlock(res.status, res.text)) {
      throw new Error("Cloudflare verification required for this source.");
    }
    if (res.status < 200 || res.status >= 400) return [];
    return parsePosts(providerContext.cheerio, res.text, baseUrl);
  } catch (err) {
    throwProviderError("Desisins", "getPosts", err);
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
    const url =
      p <= 1
        ? `${BASE_URL}/?s=${encodeURIComponent(q)}`
        : `${BASE_URL}/page/${p}/?s=${encodeURIComponent(q)}`;
    const html = await cxxxGetHtml(providerContext, url, { referer: `${BASE_URL}/`, signal });
    return parsePosts(providerContext.cheerio, html, url);
  } catch (err) {
    throwProviderError("Desisins", "getSearchPosts", err);
  }
};
