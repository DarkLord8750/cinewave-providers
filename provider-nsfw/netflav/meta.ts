import {
  cleanText,
  cxxxGetHtml,
  makeMovieMeta,
  parseOgMeta,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Info, ProviderContext } from "../../providers/types";

const BASE_URL = "https://netflav.com";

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
      cookie: "i18next=en",
      signal,
    });
    const $ = providerContext.cheerio.load(html);
    const og = parseOgMeta($, link);
    const title = cleanText(
      $("div.videodetail_2_title").first().text() || og.title,
    );
    const cast = Array.from(
      new Set(
        $("a[href^='/all?actress=']")
          .map((_: number, el: any) => cleanText($(el).text()))
          .get()
          .filter(Boolean),
      ),
    );
    const tags = Array.from(
      new Set(
        $("a[href^='/all?genre=']")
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
    throwProviderError("Netflav", "meta", err);
  }
}
