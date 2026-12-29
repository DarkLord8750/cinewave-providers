import {
  absUrl,
  cleanText,
  cxxxGet,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Post, ProviderContext } from "../../providers/types";

const BASE = "https://beeg.porn";
const SEARCH_API = "https://api-search.xv-cdn.net";
const PROVIDER = "Beeg";

function titleFromUrl(url: string): string {
  const slug = url.split("?")[0].replace(/\/+$/, "").split("/").pop() || "";
  return cleanText(slug.replace(/^\d+-/, "").replace(/-/g, " ")) || "Video";
}

function unescapeJsonStr(s: string): string {
  return s.replace(/\\\//g, "/").replace(/\\"/g, '"').replace(/\\u0026/gi, "&");
}

function parseSearchJson(raw: string): Post[] {
  const posts: Post[] = [];
  const startRe = /"video_id"\s*:\s*"?(\d+)"?/g;
  const starts: { id: string; start: number; end: number }[] = [];
  let m: RegExpExecArray | null;
  while ((m = startRe.exec(raw)) !== null) {
    starts.push({ id: m[1], start: m.index, end: m.index + m[0].length });
  }
  for (let i = 0; i < starts.length; i++) {
    const cur = starts[i];
    const nextStart = i + 1 < starts.length ? starts[i + 1].start : raw.length;
    const chunk = raw.slice(cur.end, nextStart);
    const encMatch = /"video_id_encode"\s*:\s*"([^"]+)"/.exec(chunk);
    const titleMatch = /"title"\s*:\s*"((?:[^"\\]|\\.)*)"/.exec(chunk);
    if (!encMatch || !titleMatch) continue;
    const thumbMatch = /"thumb"\s*:\s*"([^"]+)"/.exec(chunk);
    const title = cleanText(unescapeJsonStr(titleMatch[1]));
    const link = `${BASE}/xid/${cur.id}/?e=${encMatch[1]}`;
    const image = thumbMatch ? absUrl(unescapeJsonStr(thumbMatch[1]), `${BASE}/`) : "";
    if (title) posts.push({ title, link, image });
  }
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
    const url = !section
      ? safePage <= 1
        ? `${BASE}/`
        : `${BASE}/page/${safePage}/`
      : safePage <= 1
        ? `${BASE}/${section}/`
        : `${BASE}/${section}/${safePage}/`;
    const html = await cxxxGetHtml(providerContext, url, { referer: `${BASE}/`, signal });
    const $ = providerContext.cheerio.load(html);
    const posts: Post[] = [];
    $("span.item").each((_: number, elem: any) => {
      const el = $(elem);
      const a = el.find("a[href]").first();
      const rawHref = a.attr("href") || "";
      if (!rawHref || rawHref.startsWith("#") || rawHref.startsWith("javascript")) return;
      const link = absUrl(rawHref, url);
      if (!link || (!link.includes("/play/") && !link.includes("/xid/"))) return;
      const title = cleanText(
        a.attr("title") ||
          el.find(".title, span.title").first().text() ||
          el.find("img[alt]").first().attr("alt") ||
          titleFromUrl(link),
      );
      if (!title) return;
      const image = getImgSrc(el.find("img").first(), url);
      posts.push({ title, link, image });
    });
    return dedupeCxxxPosts(posts);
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
    const q = searchQuery.trim();
    if (!q) return [];
    const safePage = page > 0 ? page : 1;
    const url = `${SEARCH_API}/search/?format=ajax&k=${encodeURIComponent(q)}&p=${safePage}`;
    const res = await cxxxGet(providerContext, url, { referer: `${BASE}/`, signal });
    if (res.status < 200 || res.status >= 400 || !res.text) return [];
    return parseSearchJson(res.text);
  } catch (err) {
    throwProviderError(PROVIDER, "getSearchPosts", err);
  }
};
