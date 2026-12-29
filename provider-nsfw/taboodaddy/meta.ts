import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  makeMovieMeta,
  parseOgMeta,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Info, ProviderContext } from "../../providers/types";

const BASE_URL = "https://taboodaddy.com";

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
    const title = cleanText($("h1").first().text()) || og.title || "Taboodaddy";
    const image = absUrl(
      $('meta[itemprop="thumbnailUrl"]').attr("content") || og.image,
      BASE_URL,
    );
    const synopsis = cleanText(
      $('meta[itemprop="description"]').attr("content") ||
        $('[class*="description"]').first().text() ||
        og.description ||
        title,
    );
    const tags: string[] = [];
    const seen = new Set<string>();
    $('a[rel="tag"], a[href*="/tag/"], [class*="categor"] a').each(
      (_: number, el: any) => {
        const t = cleanText($(el).text());
        if (t && t.length < 40 && !seen.has(t)) {
          seen.add(t);
          tags.push(t);
        }
      },
    );
    return makeMovieMeta({ title, link, image, synopsis, tags });
  } catch (err) {
    throwProviderError("Taboodaddy", "meta", err);
  }
};
