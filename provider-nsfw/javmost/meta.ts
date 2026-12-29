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
    const title = cleanText(
      $('meta[property="og:title"]').attr("content") ||
        $("title").text().split(" - Watch")[0] ||
        og.title,
    );
    const image =
      og.image ||
      absUrl($("div.card-block img, img.card-img-top").first().attr("src"), link);

    const tags: string[] = [];
    $("a[href*='/genre/'], a[href*='/tag/']").each((_: number, el: any) => {
      const t = cleanText($(el).text());
      if (t && !tags.includes(t)) tags.push(t);
    });

    const cast: string[] = [];
    $("a[href*='/star/'], a[href*='/actress/']").each((_: number, el: any) => {
      const c = cleanText($(el).text());
      if (c && !cast.includes(c)) cast.push(c);
    });

    return makeMovieMeta({
      title,
      link,
      image,
      synopsis: og.description,
      tags,
      cast,
    });
  } catch (err) {
    throwProviderError("JavMost", "meta", err);
  }
};
