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
import { BASE_URL } from "./catalog";

export const getMeta = async function ({
  link,
  providerContext,
}: {
  link: string;
  provider?: string;
  providerContext: ProviderContext;
}): Promise<Info> {
  try {
    const html = await cxxxGetHtml(providerContext, link, { referer: `${BASE_URL}/` });
    const $ = providerContext.cheerio.load(html);
    const og = parseOgMeta($, link);

    if (/\/(?:series|playlist|short-film|category)\//i.test(link)) {
      const episodes: {
        title: string;
        link: string;
        type: "series";
        image?: string;
        episodeNumber?: number;
      }[] = [];
      $("li.godx-box").each((idx: number, elem: any) => {
        const box = $(elem);
        const anchor = box.find("a").first();
        const epUrl = absUrl(anchor.attr("href"), link);
        if (!epUrl) return;
        const epTitle = cleanText(box.find("h2.vtitle").first().text()) || `Episode ${idx + 1}`;
        const epPoster = getImgSrc(anchor.find("img").first(), link);
        const epMatch = /Episode\s*(\d+)/i.exec(epTitle);
        episodes.push({
          title: epTitle,
          link: epUrl,
          type: "series",
          ...(epPoster ? { image: epPoster } : {}),
          ...(epMatch ? { episodeNumber: parseInt(epMatch[1], 10) } : {}),
        });
      });

      if (episodes.length > 0) {
        const rawTitle =
          $("h1.relt").first().text().replace(/^All\s+/i, "").replace(/\s+Videos$/i, "") ||
          og.title ||
          "HiWebXSeries";
        const title = cleanText(rawTitle) || "HiWebXSeries";
        return {
          title,
          synopsis: og.description || title,
          image: og.image,
          ...(og.image ? { poster: og.image } : {}),
          imdbId: "",
          type: "series",
          linkList: [{ title: "Episodes", directLinks: episodes }],
        };
      }
    }

    const title =
      cleanText($("h1").first().text() || og.title.split("»")[0]) || "HiWebXSeries";
    return makeMovieMeta({
      title,
      link,
      image: og.image,
      synopsis: og.description,
    });
  } catch (err) {
    throwProviderError("HiWebXSeries", "getMeta", err);
  }
};
