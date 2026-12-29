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

const BASE_URL = "https://tube.perverzija.com";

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
    const title =
      cleanText($("div.title-info h1.light-title.entry-title").text()) ||
      og.title ||
      "Perverzija Video";
    const image =
      getImgSrc($("div#featured-img-id img").first(), BASE_URL) ||
      absUrl(og.image, BASE_URL);
    const synopsisParts: string[] = [];
    $("div.item-content p").each((_: number, el: any) => {
      const t = cleanText($(el).text());
      if (t) synopsisParts.push(t);
    });
    const tags: string[] = [];
    $("div.item-tax-list div a").each((_: number, el: any) => {
      const t = cleanText($(el).text());
      if (t && !tags.includes(t)) tags.push(t);
    });

    return makeMovieMeta({
      title,
      link,
      image,
      synopsis: synopsisParts.join(" ") || og.description || title,
      tags,
    });
  } catch (err) {
    throwProviderError("Perverzija", "meta", err);
  }
};
