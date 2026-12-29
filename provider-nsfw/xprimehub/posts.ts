import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  cxxxGetJson,
  dedupeCxxxPosts,
  getImgSrc,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Post, ProviderContext } from "../../providers/types";

export const DEFAULT_BASE_URL = "https://xprimehub.pics";
const DOMAINS_URL =
  "https://raw.githubusercontent.com/phisher98/Utils/refs/heads/main/domains.json";

export async function getXPrimeBaseUrl(
  providerContext: ProviderContext,
  signal?: AbortSignal,
): Promise<string> {
  try {
    const cached = await providerContext.kvStore?.get<string>("xprimehub_domain");
    if (cached && /^https?:\/\//i.test(cached)) return cached.replace(/\/+$/, "");
  } catch {
    // Ignore kvStore errors.
  }
  try {
    const domains = await cxxxGetJson<{ xprimehub?: string }>(
      providerContext,
      DOMAINS_URL,
      { timeout: 6000, signal },
    );
    const live = domains?.xprimehub?.trim();
    if (live && /^https?:\/\//i.test(live)) {
      const clean = live.replace(/\/+$/, "");
      try {
        await providerContext.kvStore?.set("xprimehub_domain", clean);
      } catch {
        // Ignore kvStore errors.
      }
      return clean;
    }
  } catch {
    // Fall back to default URL.
  }
  return DEFAULT_BASE_URL;
}

export function cleanXPrimeTitle(raw: string): string {
  let t = cleanText(raw);
  if (t.includes("[18+]")) t = t.split("[18+]").slice(1).join("[18+]");
  for (const sep of [
    "UNRATED",
    "| Free Download",
    "Free Download",
    "~ Xprimehub",
    "~Xprimehub",
    "- XprimeHub",
    "- XPrimehub",
  ]) {
    if (t.includes(sep)) t = t.split(sep)[0];
  }
  return cleanText(t) || cleanText(raw);
}

function parseXPrimeCards($: any, baseUrl: string): Post[] {
  const posts: Post[] = [];
  $(
    "article.post, article.generate-columns, article, div.movies-grid a, .elementor-loop-container .e-loop-item, div.movies-grid > div, div.result-item",
  ).each((_: number, elem: any) => {
    const el = $(elem);
    const rawTitle = cleanText(
      el
        .find("h2.entry-title, .entry-title, p.poster-title, h3, h2, a.title")
        .first()
        .text(),
    );
    if (!rawTitle) return;
    const rawHref =
      el.attr("href") ||
      el.find("h2.entry-title a, a.post-image, a").first().attr("href");
    const link = absUrl(rawHref, baseUrl);
    if (!link) return;
    const image = getImgSrc(el.find("img").first(), baseUrl);
    posts.push({
      title: cleanXPrimeTitle(rawTitle),
      link,
      image,
      type: "series",
    });
  });
  return dedupeCxxxPosts(posts);
}

export const getPosts = async ({
  filter = "",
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
    const baseUrl = await getXPrimeBaseUrl(providerContext, signal);
    const safePage = Number.isFinite(page) && page > 0 ? Math.floor(page) : 1;
    const path = String(filter || "").replace(/^\/+|\/+$/g, "");
    const url = !path
      ? safePage <= 1
        ? `${baseUrl}/`
        : `${baseUrl}/page/${safePage}/`
      : safePage <= 1
        ? `${baseUrl}/${path}/`
        : `${baseUrl}/${path}/page/${safePage}/`;
    const html = await cxxxGetHtml(providerContext, url, {
      referer: `${baseUrl}/`,
      signal,
    });
    return parseXPrimeCards(providerContext.cheerio.load(html), baseUrl);
  } catch (err) {
    throwProviderError("XPrimeHub", "posts", err);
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
    const baseUrl = await getXPrimeBaseUrl(providerContext, signal);
    const safePage = Number.isFinite(page) && page > 0 ? Math.floor(page) : 1;

    try {
      const data = await cxxxGetJson<{
        hits?: Array<{
          document?: {
            post_title?: string;
            post_thumbnail?: string;
            permalink?: string;
          };
        }>;
      }>(providerContext, `${baseUrl}/search.php?q=${q}&page=${safePage}`, {
        referer: `${baseUrl}/`,
        signal,
      });
      if (Array.isArray(data?.hits) && data.hits.length > 0) {
        const posts: Post[] = [];
        for (const hit of data.hits) {
          const d = hit?.document;
          const link = absUrl(d?.permalink || "", baseUrl);
          const rawTitle = cleanText(d?.post_title || "");
          if (!link || !rawTitle) continue;
          posts.push({
            title: cleanXPrimeTitle(rawTitle),
            link,
            image: absUrl(d?.post_thumbnail || "", baseUrl),
            type: "series",
          });
        }
        if (posts.length > 0) return dedupeCxxxPosts(posts);
      }
    } catch {
      // Fallback to WordPress search below.
    }

    const searchUrl =
      safePage <= 1
        ? `${baseUrl}/?s=${q}`
        : `${baseUrl}/page/${safePage}/?s=${q}`;
    const html = await cxxxGetHtml(providerContext, searchUrl, {
      referer: `${baseUrl}/`,
      signal,
    });
    return parseXPrimeCards(providerContext.cheerio.load(html), baseUrl);
  } catch (err) {
    throwProviderError("XPrimeHub", "search posts", err);
  }
};
