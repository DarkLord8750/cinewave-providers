import {
  cleanText,
  cxxxGetHtml,
  makeMovieMeta,
  parseOgMeta,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Info, ProviderContext } from "../../providers/types";
import { BASE_URL } from "./posts";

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
    const title = cleanText($("div.data h1").first().text() || og.title || "Video");
    const synopsis = cleanText(
      $("div.wp-content p").first().text() || og.description || title,
    );

    const tags: string[] = [];
    $("div.video-details__item_links a").each((_: number, el: any) => {
      const t = cleanText($(el).text());
      if (t && !tags.includes(t)) tags.push(t);
    });

    return makeMovieMeta({
      title,
      link,
      image: og.image,
      synopsis,
      tags,
    });
  } catch (err) {
    throwProviderError("KRX18", "meta", err);
  }
};
