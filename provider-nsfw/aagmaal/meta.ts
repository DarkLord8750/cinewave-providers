import { absUrl, cxxxGetHtml, makeMovieMeta, parseOgMeta } from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Info, ProviderContext } from "../../providers/types";
import { BASE_URL } from "./catalog";

export const getMeta = async function ({
  link,
  providerContext,
}: {
  link: string;
  provider?: string;
  providerContext: ProviderContext;
}): Promise<Info> {
  try {
    const html = await cxxxGetHtml(providerContext, link, { referer: `${BASE_URL}/` });
    const $ = providerContext.cheerio.load(html);
    const og = parseOgMeta($, link);
    const iframe = absUrl(
      $("iframe[data-litespeed-src]").first().attr("data-litespeed-src") ||
        $("iframe[src]").first().attr("src") ||
        "",
      link,
    );
    return makeMovieMeta({
      title: og.title,
      link: iframe || link,
      image: og.image,
      synopsis: og.description,
    });
  } catch (err) {
    throwProviderError("Aagmaal", "getMeta", err);
  }
};
