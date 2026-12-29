import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { Post, ProviderContext } from "../../providers/types";

const BASE_URL = "https://netflav.com";
const COOKIE = "i18next=en";

function stripBrackets(input: string): string {
  return String(input || "").replace(/\[.*?\]/g, "").trim();
}

function findPosterInScript(
  script: string,
  title: string,
  isSearch: boolean,
): string {
  if (!script || !title) return "";
  const parts = title.split(/\s+/);
  const first = stripBrackets(parts[0] || "");
  const candidates = [
    first,
    first.length > 1 ? first.slice(1) : "",
    parts.length >= 2 ? `${parts[0]} ${parts[1]}` : "",
  ].filter(Boolean);

  for (const code of candidates) {
    if (!isSearch) {
      const marker = `"code":"${code}","preview_hp":"`;
      const idx = script.indexOf(marker);
      if (idx !== -1) {
        const start = idx + marker.length;
        const end = script.indexOf('"', start);
        if (end > start) return script.slice(start, end);
      }
    } else {
      const marker = `","code":"${code}",`;
      const idx = script.indexOf(marker);
      if (idx !== -1) {
        const prevKey = '"preview":"';
        const pIdx = script.lastIndexOf(prevKey, idx);
        if (pIdx !== -1) {
          const start = pIdx + prevKey.length;
          const end = script.indexOf('"', start);
          if (end > start) return script.slice(start, end);
        }
      }
    }
  }
  return "";
}

function parseCells($: any, isSearch: boolean): Post[] {
  let script = "";
  $("script").each((_: number, el: any) => {
    const data = $(el).html() || "";
    if (data.includes("preview_hp") || (isSearch && data.includes('"preview":"'))) {
      script = data;
    }
  });

  const posts: Post[] = [];
  $("div.grid_0_cell").each((_: number, elem: any) => {
    const el = $(elem);
    const title = cleanText(el.find("div.grid_0_title").first().text());
    const link = absUrl(el.find("a").first().attr("href"), BASE_URL);
    if (!title || !link) return;
    const posterFromScript = findPosterInScript(script, title, isSearch);
    const image =
      absUrl(posterFromScript, BASE_URL) ||
      getImgSrc(el.find("img").first(), BASE_URL);
    posts.push({ title, link, image });
  });
  return dedupeCxxxPosts(posts);
}

export async function getPosts({
  filter,
  page = 1,
  signal,
  providerContext,
}: {
  filter: string;
  page: number;
  filters?: Record<string, unknown>;
  providerValue?: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  const path = String(filter || "/censored?page=");
  const url = `${BASE_URL}${path.startsWith("/") ? path : `/${path}`}${page || 1}`;
  const html = await cxxxGetHtml(providerContext, url, {
    referer: `${BASE_URL}/`,
    cookie: COOKIE,
    signal,
  });
  const $ = providerContext.cheerio.load(html);
  return parseCells($, false);
}

export async function getSearchPosts({
  searchQuery,
  page = 1,
  signal,
  providerContext,
}: {
  searchQuery: string;
  page: number;
  providerValue?: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  const q = encodeURIComponent(String(searchQuery || "").trim());
  if (!q) return [];
  const url =
    page > 1
      ? `${BASE_URL}/search?type=title&keyword=${q}&page=${page}`
      : `${BASE_URL}/search?type=title&keyword=${q}`;
  const html = await cxxxGetHtml(providerContext, url, {
    referer: `${BASE_URL}/`,
    cookie: COOKIE,
    signal,
  });
  const $ = providerContext.cheerio.load(html);
  return parseCells($, true);
}
