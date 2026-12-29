import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  getImgSrc,
  makeMovieMeta,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Info, ProviderContext } from "../../providers/types";
import { getTellyBaseUrl } from "./catalog";

export const getMeta = async function ({
  link,
  providerContext,
}: {
  link: string;
  provider?: string;
  providerContext: ProviderContext;
}): Promise<Info> {
  try {
    const baseUrl = await getTellyBaseUrl(providerContext);
    const html = await cxxxGetHtml(providerContext, link, { referer: `${baseUrl}/` });
    const $ = providerContext.cheerio.load(html);
    const title = cleanText($("div.data > h1").first().text()) || "TellyHD";
    const poster =
      absUrl($('meta[property="og:image"]').attr("content"), link) ||
      getImgSrc($("div.poster img").first(), link);
    const synopsis = cleanText($("div.wp-content > p").text()) || title;

    const episodes: {
      title: string;
      link: string;
      type: "series";
      episodeNumber: number;
    }[] = [];
    $("ul#playeroptionsul > li").each((_: number, elem: any) => {
      const li = $(elem);
      const name = cleanText(li.find("span.title").first().text());
      if (!name || /trailer|dood/i.test(name)) return;
      const type = String(li.attr("data-type") || "").trim();
      const post = String(li.attr("data-post") || "").trim();
      const nume = String(li.attr("data-nume") || "").trim();
      if (!post || !nume) return;
      episodes.push({
        title: name,
        link: JSON.stringify({ type, post, nume, url: link }),
        type: "series",
        episodeNumber: episodes.length + 1,
      });
    });

    if (episodes.length > 0) {
      return {
        title,
        synopsis,
        image: poster,
        ...(poster ? { poster } : {}),
        imdbId: "",
        type: "series",
        linkList: [{ title: "Episodes", directLinks: episodes }],
      };
    }

    return makeMovieMeta({
      title,
      link,
      image: poster,
      synopsis,
    });
  } catch (err) {
    throwProviderError("TollyPro", "getMeta", err);
  }
};
