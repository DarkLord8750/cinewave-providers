import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  getImgSrc,
  makeMovieMeta,
  parseOgMeta,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Info, ProviderContext } from "../../providers/types";

const BASE_URL = "https://www.aznude.com";

function toEmbedUrl(url: string): string {
  const clean = url.replace(/\/+$/, "");
  const last = clean.slice(clean.lastIndexOf("/") + 1).replace(/\.html$/i, "");
  return `${BASE_URL}/embed/${last}.html`;
}

export const getMeta = async ({
  link,
  signal,
  providerContext,
}: {
  link: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Info> => {
  try {
    const html = await cxxxGetHtml(providerContext, link, {
      referer: `${BASE_URL}/`,
      signal,
    });
    const $ = providerContext.cheerio.load(html);
    const og = parseOgMeta($, link);
    const poster =
      absUrl(
        $('link[rel="preload"][as="image"]').attr("href") ||
          $('img.single-page-banner__image').attr("src") ||
          og.image,
        BASE_URL,
      ) || og.image;

    if (link.includes("/azncdn/")) {
      return makeMovieMeta({
        title: og.title || "AZNude Clip",
        link: toEmbedUrl(link),
        image: poster,
        synopsis: og.description,
      });
    }

    const directLinks: { title: string; link: string; type: "series"; image?: string }[] = [];
    const seen = new Set<string>();
    $("div.media-list-item.video-list-item").each((_: number, el: any) => {
      const item = $(el);
      const anchor = item.find('a[href*="/azncdn/"]').first();
      const clipUrl = absUrl(anchor.attr("href"), BASE_URL);
      if (!clipUrl) return;
      const embedUrl = toEmbedUrl(clipUrl);
      if (seen.has(embedUrl)) return;
      seen.add(embedUrl);
      const info = item.find("div.video-info").first();
      const movieTitle = cleanText(info.find("a.video-title").text());
      const celeb = cleanText(info.find("div.video-celebs a").attr("title"));
      const epTitle =
        celeb && movieTitle
          ? `${celeb} in ${movieTitle}`
          : cleanText(anchor.find("img").attr("alt")) || `Clip ${directLinks.length + 1}`;
      const epPoster =
        getImgSrc(anchor.find("img").first(), BASE_URL) ||
        absUrl(anchor.attr("data-thumb"), BASE_URL);
      directLinks.push({
        title: epTitle,
        link: embedUrl,
        type: "series",
        ...(epPoster ? { image: epPoster } : {}),
      });
    });

    if (directLinks.length === 0) {
      throw new Error("No video clips found on this page.");
    }

    return {
      title: (og.title || "AZNude").replace(/\s*-\s*AZNude$/i, ""),
      synopsis: og.description || og.title || "AZNude",
      image: poster,
      poster,
      imdbId: "",
      type: "series",
      linkList: [
        {
          title: "Clips",
          directLinks,
        },
      ],
    };
  } catch (err) {
    throwProviderError("AzNude", "meta", err);
  }
};
