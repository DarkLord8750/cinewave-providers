import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { Post, ProviderContext } from "../../providers/types";

const BASE_URL = "https://www.hentaicity.com";

function parseItems($: any, elements: any): Post[] {
  const posts: Post[] = [];
  elements.each((_: number, elem: any) => {
    const el = $(elem);
    const linkEl = el.find("a.thumb-img").first();
    const link = absUrl(linkEl.attr("href"), BASE_URL);
    if (!link) return;
    const titleEl = el.find("p > a.video-title").first();
    const title = cleanText(
      titleEl.text() ||
        titleEl.attr("title") ||
        el.find("a.video-title").attr("title") ||
        linkEl.attr("title"),
    );
    if (!title) return;
    const imgEl = linkEl.find("img.thumbtrailer__image").first().length
      ? linkEl.find("img.thumbtrailer__image").first()
      : el.find("img[src]").first();
    const image = getImgSrc(imgEl, BASE_URL);
    posts.push({ title, link, image });
  });
  return dedupeCxxxPosts(posts);
}

export async function getPosts({
  filter,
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
  const html = await cxxxGetHtml(providerContext, `${BASE_URL}/`, {
    referer: `${BASE_URL}/`,
    signal,
  });
  const $ = providerContext.cheerio.load(html);

  if (filter === "section:new") {
    return parseItems($, $("div.new-releases > div.item"));
  }
  if (filter === "section:popular") {
    return parseItems(
      $,
      $("h2:contains(Most Popular Videos) ~ div.thumb-list > div.outer-item > div.item"),
    );
  }
  if (filter === "section:recent") {
    const container = $("h2:contains(Recent Videos) ~ div#taglink.thumb-list").first();
    return parseItems($, container.find("div.recent > div.item"));
  }
  return parseItems($, $("div.item"));
}

export async function getSearchPosts({
  searchQuery,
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
  const html = await cxxxGetHtml(
    providerContext,
    `${BASE_URL}/search/video/${q}`,
    {
      referer: `${BASE_URL}/`,
      signal,
    },
  );
  const $ = providerContext.cheerio.load(html);
  return parseItems(
    $,
    $("section.content > div.thumb-list div.outer-item > div.item"),
  );
}
