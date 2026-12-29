import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Post, ProviderType } from "../../providers/types";

const BASE_URL = "https://familypornhd.com";
const PROVIDER_NAME = "FamilyPornHD";

function pickUploadImage(cardHtml: string): string {
  const re =
    /(?:https?:\/\/[^\s"'\\<>()]+?)?\/wp-content\/uploads\/[^\s"'\\<>()]+?\.(?:jpe?g|png|webp)/gi;
  const sizeRe = /-(\d+)x(\d+)\.(?:jpe?g|png|webp)$/i;
  const seen = new Set<string>();
  let best = "";
  let bestArea = -1;
  let m: RegExpExecArray | null;
  while ((m = re.exec(cardHtml)) !== null) {
    const val = m[0];
    if (seen.has(val)) continue;
    seen.add(val);
    if (/favicon|cropped-|\/logo|light-normal/i.test(val)) continue;
    const sm = sizeRe.exec(val);
    const area = sm ? parseInt(sm[1], 10) * parseInt(sm[2], 10) : Number.MAX_SAFE_INTEGER;
    if (area > bestArea) {
      bestArea = area;
      best = val;
    }
  }
  return best ? absUrl(best, BASE_URL) : "";
}

function parseCards($: any): Post[] {
  const items = $("li.g1-collection-item");
  const list = items.length > 0 ? items : $("article");
  const posts: Post[] = [];
  list.each((_: number, el: any) => {
    const node = $(el);
    const a = node.find("h3 a, .entry-title a, a[rel='bookmark']").first();
    const link = absUrl(a.attr("href"), BASE_URL);
    const title = cleanText(a.text()) || cleanText(a.attr("title"));
    if (!link || !title) return;
    const image = pickUploadImage($.html(node) || "");
    posts.push({ title, link, image });
  });
  return dedupeCxxxPosts(posts);
}

export const getPosts = async function ({
  filter,
  page,
  signal,
  providerContext,
}: Parameters<ProviderType["GetHomePosts"]>[0]): Promise<Post[]> {
  try {
    const trimmed = String(filter || "").replace(/^\/+|\/+$/g, "");
    const base = trimmed ? `${BASE_URL}/${trimmed}/` : `${BASE_URL}/`;
    const p = Math.max(1, page || 1);
    const url = p > 1 ? `${base}page/${p}/` : base;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    const $ = providerContext.cheerio.load(html);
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
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    const $ = providerContext.cheerio.load(html);
    return parseCards($);
  } catch (err) {
    throwProviderError(PROVIDER_NAME, "getSearchPosts", err);
  }
};
