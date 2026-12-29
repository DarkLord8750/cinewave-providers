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
    const title = cleanText(
      $('meta[property="og:title"]').attr("content") ||
        $("title").text().split(" - JAV")[0] ||
        og.title,
    );

    const tags: string[] = [];
    $(".video-tags a, a[href*='/tag/'], a[href*='/category/']").each(
      (_: number, el: any) => {
        const t = cleanText($(el).text());
        if (t && !tags.includes(t)) tags.push(t);
      },
    );

    const cast: string[] = [];
    $(".video-actors a, a[href*='/actress/'], a[href*='/star/']").each(
      (_: number, el: any) => {
        const c = cleanText($(el).text());
        if (c && !cast.includes(c)) cast.push(c);
      },
    );

    return makeMovieMeta({
      title,
      link,
      image: og.image,
      synopsis: og.description,
      tags,
      cast,
    });
  } catch (err) {
    throwProviderError("JAVHd", "meta", err);
  }
};
