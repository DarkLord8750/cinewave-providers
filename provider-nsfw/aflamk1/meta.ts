import {
  cleanText,
  cxxxGetHtml,
  makeMovieMeta,
  parseOgMeta,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Info, ProviderContext } from "../../providers/types";

const BASE_URL = "https://www.aflamk1.net";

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
    const seen = new Set<string>();
    $('a[href*="/categories/"], a[href*="/tags/"]').each((_: number, el: any) => {
      const t = cleanText($(el).text());
      if (t && t.length < 40 && !seen.has(t)) {
        seen.add(t);
        tags.push(t);
      }
    });
    return makeMovieMeta({
      title: og.title || "Aflamk1 Video",
      link,
      image: og.image,
      synopsis: og.description,
      tags,
    });
  } catch (err) {
    throwProviderError("Aflamk1", "meta", err);
  }
};
