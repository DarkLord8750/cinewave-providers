import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { Post, ProviderContext } from "../../providers/types";

const BASE_URL = "https://hentaihaven.xxx";

function parseItems($: any, elements: any): Post[] {
  const posts: Post[] = [];
  elements.each((_: number, elem: any) => {
    const innerDiv = $(elem).find("div").first();
    const firstA = innerDiv.find("a").first();
    const link = absUrl(firstA.attr("href"), BASE_URL);
    if (!link) return;
    const title = cleanText(firstA.attr("title") || firstA.text());
    if (!title) return;
    const img = firstA.find("img").first();
    const image = getImgSrc(img, BASE_URL);
    const yearText = cleanText(innerDiv.find("span.c-new-tag a").attr("title"));
    const ym = /(\d{4})$/.exec(yearText);
    const year = ym ? parseInt(ym[1], 10) : undefined;
    posts.push({ title, link, image, ...(year ? { year } : {}) });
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
  if (filter === "home") {
    const html = await cxxxGetHtml(providerContext, `${BASE_URL}/`, {
      referer: `${BASE_URL}/`,
      signal,
    });
    const $ = providerContext.cheerio.load(html);
    return parseItems(
      $,
      $("body div.c-tabs-item div.vraven_home_slider div.page-content-listing div.item.vraven_item.badge-pos-1"),
    );
  }

  const queryPart = filter.includes("?") ? filter.slice(filter.indexOf("?")) : "";
  const url =
    page > 1
      ? `${BASE_URL}/page/${page}/${queryPart}`
      : `${BASE_URL}/${queryPart}`;
  const html = await cxxxGetHtml(providerContext, url, {
    referer: `${BASE_URL}/`,
    signal,
  });
  const $ = providerContext.cheerio.load(html);
  const searchRows = parseItems($, $("div.c-tabs-item div.row.c-tabs-item__content"));
  if (searchRows.length > 0) return searchRows;
  return parseItems(
    $,
    $("div.page-content-listing div.item.vraven_item, div.c-tabs-item div.item"),
  );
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
      ? `${BASE_URL}/page/${page}/?s=${q}&post_type=wp-manga`
      : `${BASE_URL}/?s=${q}&post_type=wp-manga`;
  const html = await cxxxGetHtml(providerContext, url, {
    referer: `${BASE_URL}/`,
    signal,
  });
  const $ = providerContext.cheerio.load(html);
  return parseItems($, $("div.c-tabs-item div.row.c-tabs-item__content"));
}
