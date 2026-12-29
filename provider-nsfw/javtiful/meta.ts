import {
  cleanText,
  cxxxGetHtml,
  makeMovieMeta,
  parseOgMeta,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Info, ProviderContext } from "../../providers/types";

const BASE_URL = "https://javtiful.com";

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
    const title = cleanText(
      og.title || $("title").first().text().split(" - Javtiful")[0],
    );
    const tags = Array.from(
      new Set(
        $("a[href*='/tag/'], a[href*='/category/']")
          .map((_: number, el: any) => cleanText($(el).text()))
          .get()
          .filter(Boolean),
      ),
    );
    const cast = Array.from(
      new Set(
        $("a[href*='/model/'], a[href*='/actress/']")
          .map((_: number, el: any) => cleanText($(el).text()))
          .get()
          .filter(Boolean),
      ),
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
    throwProviderError("Javtiful", "meta", err);
  }
}
