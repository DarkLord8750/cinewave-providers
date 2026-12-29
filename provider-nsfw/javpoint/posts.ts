import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Post, ProviderContext } from "../../providers/types";

export const JAVDOE_URL = "https://javdoe.sh";
export const JAVGG_URL = "https://javgg.net";
export const JAVGURU_URL = "https://jav.guru";
export const JAVENGLISH_URL = "https://javenglish.cc";
export const JAVANGEL_URL = "https://jav-angel.net";

function parseJavdoe($: any): Post[] {
  const posts: Post[] = [];
  $("ul.videos > li").each((_: number, el: any) => {
    const item = $(el);
    const a = item.find("div.video > a, a[href*='/video/'], a").first();
    const link = absUrl(a.attr("href"), JAVDOE_URL);
    const title = cleanText(
      a.attr("title") || item.find("span.title, h3, h2").first().text(),
    );
    if (!link || !title) return;
    const image = getImgSrc(item.find("img").first(), JAVDOE_URL);
    posts.push({ title, link, image, type: "movie" });
  });
  return dedupeCxxxPosts(posts);
}

function parseJavgg($: any, isSearch = false): Post[] {
  const posts: Post[] = [];
  const selector = isSearch ? "article" : "div.items > article";
  $(selector).each((_: number, el: any) => {
    const item = $(el);
    const a = isSearch
      ? item.find("div.image a, div.details a, a").first()
      : item.find("div.poster > a, a").first();
    const link = absUrl(a.attr("href"), JAVGG_URL);
    const title = cleanText(
      (isSearch ? item.find("div.details a").first().text() : a.attr("title")) ||
        a.attr("title") ||
        item.find("div.details a, h3, h2").first().text(),
    );
    if (!link || !title) return;
    const image = getImgSrc(
      item.find(isSearch ? "div.image img, img" : "div.poster img, img").first(),
      JAVGG_URL,
    );
    posts.push({ title, link, image, type: "movie" });
  });
  return dedupeCxxxPosts(posts);
}

function parseJavguru($: any): Post[] {
  const posts: Post[] = [];
  $("#main > div").each((_: number, el: any) => {
    const item = $(el);
    const a = item.find("div > div > div > a, div.imgg a, a").first();
    const link = absUrl(a.attr("href"), JAVGURU_URL);
    const img = item.find("img").first();
    const title = cleanText(
      img.attr("alt") || item.find("h2, h3, a").first().text(),
    );
    if (!link || !title) return;
    const image = getImgSrc(img, JAVGURU_URL);
    posts.push({ title, link, image, aspectRatio: 16 / 9, type: "movie" });
  });
  return dedupeCxxxPosts(posts);
}

function parseJavEnglish($: any): Post[] {
  const posts: Post[] = [];
  $("div.videos-list > article, article").each((_: number, el: any) => {
    const item = $(el);
    const a = item.find("a[href*='/video/'], a").first();
    const link = absUrl(a.attr("href"), JAVENGLISH_URL);
    const title = cleanText(
      item.find("a > header > span, h3, h2").first().text() || a.attr("title"),
    );
    if (!link || !title) return;
    const image = getImgSrc(
      item.find("div.post-thumbnail img, img").first(),
      JAVENGLISH_URL,
    );
    posts.push({ title, link, image, aspectRatio: 16 / 9, type: "movie" });
  });
  return dedupeCxxxPosts(posts);
}

function parseJavangel($: any): Post[] {
  const posts: Post[] = [];
  $("div.tdb_module_loop > div, div.td-module-thumb, div.td_module_wrap").each(
    (_: number, el: any) => {
      const item = $(el);
      const a = item.find("h3 a, a[href*='jav-angel'], a").first();
      const link = absUrl(a.attr("href"), JAVANGEL_URL);
      const title = cleanText(
        a.attr("title") || item.find("h3, h2, a").first().text(),
      );
      if (!link || !title) return;
      const spanImg = item
        .find("span.entry-thumb, span[data-img-url]")
        .first()
        .attr("data-img-url");
      const image =
        absUrl(spanImg, JAVANGEL_URL) ||
        getImgSrc(item.find("img").first(), JAVANGEL_URL);
      posts.push({ title, link, image, aspectRatio: 16 / 9, type: "movie" });
    },
  );
  return dedupeCxxxPosts(posts);
}

export const getPosts = async ({
  filter = "javdoe:recent",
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
    const safePage = Number.isFinite(page) && page > 0 ? Math.floor(page) : 1;
    const sepIdx = filter.indexOf(":");
    const site = sepIdx > 0 ? filter.slice(0, sepIdx) : "javdoe";
    const path = sepIdx > 0 ? filter.slice(sepIdx + 1) : filter || "recent";
    const { cheerio } = providerContext;

    if (site === "javgg") {
      const url = `${JAVGG_URL}/${path}/page/${safePage}`;
      const html = await cxxxGetHtml(providerContext, url, {
        referer: `${JAVGG_URL}/`,
        signal,
      });
      return parseJavgg(cheerio.load(html));
    }
    if (site === "javguru") {
      const url = `${JAVGURU_URL}/${path}/page/${safePage}`;
      const html = await cxxxGetHtml(providerContext, url, {
        referer: `${JAVGURU_URL}/`,
        signal,
      });
      return parseJavguru(cheerio.load(html));
    }
    if (site === "javenglish") {
      const url = path.includes("category")
        ? `${JAVENGLISH_URL}/${path}/page/${safePage}`
        : `${JAVENGLISH_URL}/page/${safePage}/${path}`;
      const html = await cxxxGetHtml(providerContext, url, {
        referer: `${JAVENGLISH_URL}/`,
        signal,
      });
      return parseJavEnglish(cheerio.load(html));
    }
    if (site === "javangel") {
      const url =
        safePage <= 1
          ? `${JAVANGEL_URL}/${path}/`
          : `${JAVANGEL_URL}/${path}/page/${safePage}/`;
      const html = await cxxxGetHtml(providerContext, url, {
        referer: `${JAVANGEL_URL}/`,
        signal,
      });
      return parseJavangel(cheerio.load(html));
    }

    const url =
      safePage <= 1
        ? `${JAVDOE_URL}/${path}/`
        : `${JAVDOE_URL}/${path}/${safePage}/`;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${JAVDOE_URL}/`,
      signal,
    });
    return parseJavdoe(cheerio.load(html));
  } catch (err) {
    throwProviderError("JAVPoint", "posts", err);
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
    const q = String(searchQuery || "").trim().replace(/\s+/g, "+");
    if (!q) return [];
    const safePage = Number.isFinite(page) && page > 0 ? Math.floor(page) : 1;
    const { cheerio } = providerContext;

    const tasks = [
      cxxxGetHtml(
        providerContext,
        `${JAVDOE_URL}/search/video/?s=${q}&page=${safePage}`,
        { referer: `${JAVDOE_URL}/`, signal },
      ).then((h) => parseJavdoe(cheerio.load(h))),
      cxxxGetHtml(
        providerContext,
        `${JAVGG_URL}/jav/page/${safePage}?s=${q}`,
        { referer: `${JAVGG_URL}/`, signal },
      ).then((h) => parseJavgg(cheerio.load(h), true)),
      cxxxGetHtml(
        providerContext,
        `${JAVGURU_URL}/page/${safePage}/?s=${q}`,
        { referer: `${JAVGURU_URL}/`, signal },
      ).then((h) => parseJavguru(cheerio.load(h))),
      cxxxGetHtml(
        providerContext,
        `${JAVENGLISH_URL}/page/${safePage}/?s=${q}`,
        { referer: `${JAVENGLISH_URL}/`, signal },
      ).then((h) => parseJavEnglish(cheerio.load(h))),
      cxxxGetHtml(
        providerContext,
        safePage <= 1
          ? `${JAVANGEL_URL}/?s=${q}`
          : `${JAVANGEL_URL}/page/${safePage}/?s=${q}`,
        { referer: `${JAVANGEL_URL}/`, signal },
      ).then((h) => parseJavangel(cheerio.load(h))),
    ];

    const settled = await Promise.allSettled(tasks);
    const merged: Post[] = [];
    for (const r of settled) {
      if (r.status === "fulfilled") merged.push(...r.value);
    }
    return dedupeCxxxPosts(merged);
  } catch (err) {
    throwProviderError("JAVPoint", "search posts", err);
  }
};
