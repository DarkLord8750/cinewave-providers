import {
  cleanText,
  cxxxGetHtml,
  makeMovieMeta,
  parseOgMeta,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Info, ProviderContext } from "../../providers/types";

const BASE_URL = "https://hstream.moe";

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
    const title = cleanText($("div.relative h1").first().text() || og.title);
    const tags = Array.from(
      new Set(
        $("ul.list-none.text-center li a")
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
    });
  } catch (err) {
    throwProviderError("HStream", "meta", err);
  }
}
