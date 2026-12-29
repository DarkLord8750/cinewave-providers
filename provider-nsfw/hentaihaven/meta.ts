import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  getImgSrc,
  makeMovieMeta,
  parseOgMeta,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Info, ProviderContext } from "../../providers/types";

const BASE_URL = "https://hentaihaven.xxx";

export async function getMeta({
  link,
  signal,
  providerContext,
}: {
  link: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Info> {
  try {
    const html = await cxxxGetHtml(providerContext, link, {
      referer: `${BASE_URL}/`,
      signal,
    });
    const $ = providerContext.cheerio.load(html);
    const og = parseOgMeta($, link);
    const title = cleanText(
      $('meta[name="title"]').attr("content") || og.title,
    );
    const synopsis =
      cleanText($("div.description-summary").text()) || og.description;

    const rawEpisodes: {
      title: string;
      link: string;
      type: "series";
      episodeNumber?: number;
      image?: string;
    }[] = [];

    $("body div.page-content-listing.single-page")
      .first()
      .find("li")
      .each((_: number, elem: any) => {
        const innerA = $(elem).find("a").first();
        const epLink = absUrl(innerA.attr("href"), BASE_URL);
        if (!epLink) return;
        const epName = cleanText(innerA.text()) || "Episode";
        const digits = epName.replace(/\D+/g, "");
        const epNum = digits ? parseInt(digits, 10) : undefined;
        const epPoster = getImgSrc(innerA.find("img").first(), BASE_URL);
        rawEpisodes.push({
          title: epName,
          link: epLink,
          type: "series",
          ...(epNum ? { episodeNumber: epNum } : {}),
          ...(epPoster ? { image: epPoster } : {}),
        });
      });

    if (rawEpisodes.length === 0) {
      return makeMovieMeta({
        title,
        link,
        image: og.image,
        synopsis,
      });
    }

    const episodes = rawEpisodes.reverse();
    return {
      title,
      synopsis,
      image: og.image,
      ...(og.image ? { poster: og.image } : {}),
      imdbId: "",
      type: "series",
      isAnime: true,
      webUrl: link,
      linkList: [
        {
          title: "Episodes",
          directLinks: episodes,
        },
      ],
    };
  } catch (err) {
    throwProviderError("HentaiHaven", "meta", err);
  }
}
