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
import { Post, ProviderType } from "../../providers/types";

const BASE_URL = "https://ww3.pornhoarder.org";
const AJAX_URL = `${BASE_URL}/ajax_search.php`;
const PROVIDER_NAME = "Pornhoarder";

const SERVER_IDS = ["40", "45", "12", "29", "25", "41", "46", "17", "44", "42", "43"];

function buildSearchBody(query: string, isLatest: boolean, page: number): string {
  const parts = [
    `search=${encodeURIComponent(query)}`,
    `sort=${isLatest ? "0" : "2"}`,
    "date=0",
    ...SERVER_IDS.map((id) => `servers%5B%5D=${id}`),
    "author=0",
    `page=${Math.max(1, page || 1)}`,
  ];
  return parts.join("&");
}

function parseCards($: any): Post[] {
  const posts: Post[] = [];
  $(".video article").each((_: number, el: any) => {
    const node = $(el);
    const title = cleanText(node.find(".video-content h1").first().text()).replace(
      /\s*\|\s*PornHoarder\.tv\s*$/i,
      "",
    );
    const link = absUrl(node.find(".video-link").first().attr("href"), BASE_URL);
    if (!title || !link) return;
    const image =
      getImgSrc(node.find(".video-image.primary.b-lazy").first(), BASE_URL) ||
      getImgSrc(node.find("img").first(), BASE_URL);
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
    const p = Math.max(1, page || 1);
    let html = "";
    if (filter === "Latest" || filter === "Popular") {
      const res = await cxxxPost(
        providerContext,
        AJAX_URL,
        buildSearchBody("", filter === "Latest", p),
        {
          referer: `${BASE_URL}/`,
          signal,
          headers: {
            "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
            "X-Requested-With": "XMLHttpRequest",
          },
        },
      );
      if (isCloudflareBlock(res.status, res.text)) {
        throw new Error("Cloudflare verification required for this source.");
      }
      if (res.status < 200 || res.status >= 400) {
        throw new Error(`HTTP ${res.status || "error"} loading ${BASE_URL}`);
      }
      html = res.text;
    } else {
      const path = String(filter || "/trending-videos/");
      html = await cxxxGetHtml(providerContext, `${BASE_URL}${path}?page=${p}`, {
        referer: `${BASE_URL}/`,
        signal,
      });
    }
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
    const q = cleanText(searchQuery);
    if (!q) return [];
    const res = await cxxxPost(
      providerContext,
      AJAX_URL,
      buildSearchBody(q, true, Math.max(1, page || 1)),
      {
        referer: `${BASE_URL}/`,
        signal,
        headers: {
          "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
          "X-Requested-With": "XMLHttpRequest",
        },
      },
    );
    if (isCloudflareBlock(res.status, res.text)) {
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
