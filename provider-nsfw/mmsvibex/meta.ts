import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  getImgSrc,
  makeMovieMeta,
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
    const title = cleanText($("h1").first().text()) || "Mmsvibex";
    const image = getImgSrc($(".post-thumbnail img").first(), link);
    const synopsis = cleanText($(".entry-content p").first().text()) || title;
    const tags: string[] = [];
    $(".tag-link").each((_: number, el: any) => {
      const t = cleanText($(el).text());
      if (t) tags.push(t);
    });

    const episodes: {
      title: string;
      link: string;
      type: "series";
      seasonNumber: number;
      episodeNumber: number;
      image?: string;
    }[] = [];
    $("a.mms-image-album-item").each((idx: number, elem: any) => {
      const el = $(elem);
      const epLink = absUrl(el.attr("href"), link) || link;
      const epTitle = cleanText(el.attr("title")) || `Episode ${idx + 1}`;
      const epImg = getImgSrc(el.find("img").first(), link);
      episodes.push({
        title: epTitle,
        link: epLink,
        type: "series",
        seasonNumber: 1,
        episodeNumber: idx + 1,
        ...(epImg ? { image: epImg } : {}),
      });
    });

    if (episodes.length > 0) {
      return {
        title,
        synopsis,
        image,
        ...(image ? { poster: image } : {}),
        imdbId: "",
        type: "series",
        ...(tags.length > 0 ? { tags: tags.slice(0, 15) } : {}),
        linkList: [{ title: "Season 1", seasonNumber: 1, directLinks: episodes }],
      };
    }

    return makeMovieMeta({ title, link, image, synopsis, tags });
  } catch (err) {
    throwProviderError("Mmsvibex", "getMeta", err);
  }
};
