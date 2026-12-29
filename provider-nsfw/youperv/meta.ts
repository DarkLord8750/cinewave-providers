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
    const tags: string[] = [];
    $("a[href*='/tag/'], .item-tags a").each((_: number, el: any) => {
      const t = cleanText($(el).text());
      if (t && t.length < 40 && !tags.includes(t) && tags.length < 12) {
        tags.push(t);
      }
    });
    return makeMovieMeta({
      title: og.title,
      link,
      image: og.image,
      synopsis: og.description,
      tags,
    });
  } catch (err) {
    throwProviderError("Youperv", "meta", err);
  }
};
