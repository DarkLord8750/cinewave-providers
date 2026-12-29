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

const BASE_URL = "https://x-x-x.tube";
const COOKIE = "kt_tcookie=1; kt_is_visited=1";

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
      cookie: COOKIE,
      signal,
    });
    const $ = providerContext.cheerio.load(html);
    const og = parseOgMeta($, link);

    if (link.includes("/categories/") || !link.includes("/videos/")) {
      const title =
        cleanText($("h1, div.heading .title").first().text()) ||
        cleanText($("title").text().split("|")[0]) ||
        "Category";
      const synopsis = cleanText(
        $('meta[name="description"]').attr("content") || title,
      );
      const directLinks: {
        title: string;
        episodeNumber: number;
        link: string;
        type: "series";
        image?: string;
      }[] = [];
      const seen = new Set<string>();
      $("div.thumb-inner").each((_: number, el: any) => {
        const card = $(el);
        const a = card.find('a[href*="/videos/"]').first();
        const epUrl = absUrl(a.attr("href"), BASE_URL);
        if (!epUrl || seen.has(epUrl)) return;
        seen.add(epUrl);
        const img = card.find("div.img img, img").first();
        const epTitle =
          cleanText(
            card.find("div.title, .info-thumb .title").first().text() ||
              a.attr("title") ||
              img.attr("alt"),
          ) || `Video ${directLinks.length + 1}`;
        const duration = cleanText(
          card.find("div.duration, span.duration").first().text(),
        );
        const epPoster =
          absUrl(img.attr("data-original") || "", BASE_URL) ||
          getImgSrc(img, BASE_URL);
        directLinks.push({
          title: duration ? `${epTitle} (${duration})` : epTitle,
          episodeNumber: directLinks.length + 1,
          link: epUrl,
          type: "series",
          ...(epPoster ? { image: epPoster } : {}),
        });
      });

      const poster = directLinks[0]?.image || og.image || "";
      return {
        title,
        synopsis,
        image: poster,
        poster,
        imdbId: "",
        type: "series",
        linkList: [{ title: "Videos", directLinks }],
      };
    }

    const title =
      cleanText($("h1, div.heading .title").first().text()) ||
      cleanText(og.title) ||
      cleanText(
        $("title")
          .text()
          .replace(/^Watch\s+/i, "")
          .split(" XXX Porn")[0]
          .split("|")[0],
      ) ||
      "XXXTube Video";
    const synopsis = cleanText(
      $('meta[name="description"]').attr("content") ||
        $(".aside .model_description").text() ||
        og.description ||
        title,
    );
    const previewMatch = /preview_url\s*:\s*['"]([^'"]+)['"]/.exec(html);
    const videoId = /\/videos\/(\d+)\//.exec(link)?.[1];
    const computedPoster = videoId
      ? `${BASE_URL}/contents/videos_screenshots/${Math.floor(parseInt(videoId, 10) / 1000) * 1000}/${videoId}/previewpaid.mp4.jpg`
      : "";
    const image = absUrl(
      previewMatch?.[1] ||
        og.image ||
        $(".player-inner img, .thumb img").first().attr("src") ||
        computedPoster,
      BASE_URL,
    );
    const tags: string[] = [];
    const seen = new Set<string>();
    const kw = $('meta[name="keywords"]').attr("content") || "";
    for (const part of kw.split(",")) {
      const t = cleanText(part);
      if (t && t.toLowerCase() !== "xxx tube" && !seen.has(t)) {
        seen.add(t);
        tags.push(t);
      }
    }
    $('a[href*="/categories/"], a[href*="/tags/"], a[href*="/models/"]').each(
      (_: number, el: any) => {
        const t = cleanText($(el).text());
        if (t && t.length < 35 && !seen.has(t)) {
          seen.add(t);
          tags.push(t);
        }
      },
    );

    return makeMovieMeta({ title, link, image, synopsis, tags });
  } catch (err) {
    throwProviderError("XXXTube", "meta", err);
  }
};
