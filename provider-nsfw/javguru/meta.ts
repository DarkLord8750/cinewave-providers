import {
  absUrl,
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
    const title = cleanText($("h1.titl").first().text() || og.title || "Video");
    const image =
      absUrl($("div.large-screenimg img").first().attr("src"), link) ||
      og.image;
    const synopsis = cleanText(
      $("div.wp-content p").first().text() || og.description || title,
    );

    const tags: string[] = [];
    $("div.infometa a[href*='/genre/'], div.infometa a[href*='/tag/']").each(
      (_: number, el: any) => {
        const t = cleanText($(el).text());
        if (t && !tags.includes(t)) tags.push(t);
      },
    );

    const cast: string[] = [];
    $("div.infometa a[href*='/actress/']").each((_: number, el: any) => {
      const c = cleanText($(el).text());
      if (c && !cast.includes(c)) cast.push(c);
    });

    return makeMovieMeta({ title, link, image, synopsis, tags, cast });
  } catch (err) {
    throwProviderError("JavGuru", "meta", err);
  }
};
