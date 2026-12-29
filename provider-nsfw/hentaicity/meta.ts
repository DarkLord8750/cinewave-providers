import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  makeMovieMeta,
  parseOgMeta,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Info, ProviderContext } from "../../providers/types";

const BASE_URL = "https://www.hentaicity.com";

export async function getMeta({
  link,
  signal,
  providerContext,
}: {
  link: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Info> {
  try {
    const html = await cxxxGetHtml(providerContext, link, {
      referer: `${BASE_URL}/`,
      signal,
    });
    const $ = providerContext.cheerio.load(html);
    const og = parseOgMeta($, link);
    const title = cleanText($("h1").first().text() || og.title);
    const poster =
      absUrl($("div#playerz video").first().attr("poster"), BASE_URL) ||
      og.image;
    const rawDesc = $("div.detail-box > div.ubox-text").first().text();
    const synopsis = cleanText(rawDesc) || og.description;
    const tags = Array.from(
      new Set(
        $("div#taglink a:not(:has(svg))")
          .map((_: number, el: any) => cleanText($(el).text()))
          .get()
          .filter(Boolean),
      ),
    );
    const rating = cleanText($("div.info span:contains('%')").first().text());

    return makeMovieMeta({
      title,
      link,
      image: poster,
      synopsis,
      tags,
      rating: rating || undefined,
    });
  } catch (err) {
    throwProviderError("HentaiCity", "meta", err);
  }
}
