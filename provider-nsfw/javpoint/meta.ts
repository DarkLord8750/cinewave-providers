import {
  cleanText,
  cxxxGetHtml,
  getOrigin,
  makeMovieMeta,
  parseOgMeta,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Info, ProviderContext } from "../../providers/types";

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
    const origin = getOrigin(link);
    const html = await cxxxGetHtml(providerContext, link, {
      referer: origin ? `${origin}/` : undefined,
      signal,
    });
    const $ = providerContext.cheerio.load(html);
    const og = parseOgMeta($, link);
    const title = cleanText(
      og.title || $("div.posts > h1, h1").first().text() || "Video",
    );

    const tags: string[] = [];
    $(
      "div.tags a, div.sgeneros a, div.td-post-source-tags a, a[href*='/tag/'], a[href*='/genre/'], a[href*='/category/']",
    ).each((_: number, el: any) => {
      const t = cleanText($(el).text());
      if (t && !tags.includes(t)) tags.push(t);
    });

    return makeMovieMeta({
      title,
      link,
      image: og.image,
      synopsis: og.description,
      tags,
    });
  } catch (err) {
    throwProviderError("JAVPoint", "meta", err);
  }
};
