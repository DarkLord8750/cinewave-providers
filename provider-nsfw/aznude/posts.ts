import {
  absUrl,
  cleanText,
  cxxxGet,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Post, ProviderContext } from "../../providers/types";

const BASE_URL = "https://www.aznude.com";

function parseVideoCards($: any): Post[] {
  const posts: Post[] = [];
  $("div.media-list-item.video-list-item").each((_: number, el: any) => {
    const item = $(el);
    const anchor = item.find('a[href*="/azncdn/"]').first();
    const href = absUrl(anchor.attr("href"), BASE_URL);
    if (!href) return;
    const info = item.find("div.video-info").first();
    const movieTitle = cleanText(info.find("a.video-title").text());
    const celeb = cleanText(info.find("div.video-celebs a").attr("title"));
    const title =
      celeb && movieTitle
        ? `${celeb} in ${movieTitle}`
        : movieTitle || cleanText(anchor.find("img").attr("alt"));
    if (!title) return;
    const img = anchor.find("img").first();
    const image =
      getImgSrc(img, BASE_URL) || absUrl(anchor.attr("data-thumb"), BASE_URL);
    posts.push({ title, link: href, image, aspectRatio: 16 / 9 });
  });
  return dedupeCxxxPosts(posts);
}

function parseCelebCards($: any): Post[] {
  const posts: Post[] = [];
  $("div.vertical-list__item").each((_: number, el: any) => {
    const item = $(el);
    const anchor = item.find('a[href*="/view/celeb/"]').first();
    const href = absUrl(anchor.attr("href"), BASE_URL);
    const title = cleanText(item.find("div.vertical-list__title").text());
    if (!href || !title) return;
    const image = getImgSrc(anchor.find("img").first(), BASE_URL);
    posts.push({ title, link: href, image });
  });
  return dedupeCxxxPosts(posts);
}

function decodeDdgTarget(href: string): string {
  const idx = href.indexOf("uddg=");
  if (idx === -1) return "";
  const raw = href.slice(idx + 5).split("&")[0];
  try {
    return decodeURIComponent(raw);
  } catch {
    return "";
  }
}

export const getPosts = async ({
  filter = "browse/videos/trending",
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
    const path = String(filter || "browse/videos/trending").replace(/^\/+|\/+$/g, "");
    const url = `${BASE_URL}/${path}/${page}.html`;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    const $ = providerContext.cheerio.load(html);
    return path.startsWith("browse/celebs")
      ? parseCelebCards($)
      : parseVideoCards($);
  } catch (err) {
    throwProviderError("AzNude", "posts", err);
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
    if (page > 1) return [];
    const query = String(searchQuery || "").trim();
    if (!query) return [];
    const results: Post[] = [];

    const tag = query.toLowerCase().replace(/\s+/g, "");
    if (tag) {
      try {
        const tagHtml = await cxxxGetHtml(
          providerContext,
          `${BASE_URL}/tags/vids/${encodeURIComponent(tag)}/1.html`,
          { referer: `${BASE_URL}/`, signal },
        );
        results.push(...parseVideoCards(providerContext.cheerio.load(tagHtml)));
      } catch {
        // Optional tag search may 404.
      }
    }

    if (results.length < 5) {
      try {
        const ddgUrl = `https://html.duckduckgo.com/html/?q=site%3Aaznude.com+${encodeURIComponent(query)}`;
        const ddgRes = await cxxxGet(providerContext, ddgUrl, {
          referer: "https://duckduckgo.com/",
          signal,
        });
        if (ddgRes.status >= 200 && ddgRes.status < 400 && ddgRes.text) {
          const $ = providerContext.cheerio.load(ddgRes.text);
          const seen = new Set<string>(results.map((r) => r.link));
          $("a.result__a").each((_: number, el: any) => {
            if (results.length >= 25) return;
            const anchor = $(el);
            const target = decodeDdgTarget(String(anchor.attr("href") || ""));
            if (
              !target ||
              !target.includes("aznude.com") ||
              (!target.includes("/view/celeb/") &&
                !target.includes("/view/movie/") &&
                !target.includes("/azncdn/")) ||
              seen.has(target)
            ) {
              return;
            }
            seen.add(target);
            const title = cleanText(
              anchor
                .text()
                .replace(/\s*-\s*AZNude$/i, "")
                .replace(/\s+Nude$/i, ""),
            );
            if (!title) return;
            results.push({ title, link: target, image: "" });
          });
        }
      } catch {
        // Ignore DuckDuckGo errors.
      }
    }

    return dedupeCxxxPosts(results);
  } catch (err) {
    throwProviderError("AzNude", "search posts", err);
  }
};
