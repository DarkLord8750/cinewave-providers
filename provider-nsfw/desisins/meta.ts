import { cleanText, cxxxGetHtml, makeMovieMeta, parseOgMeta } from "../cxxxCommon";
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
    const title = cleanText($("h1").first().text()) || og.title || "Desisins";
    const synopsis = cleanText($("div.g1-meta").first().text()) || og.description || title;
    return makeMovieMeta({
      title,
      link,
      image: og.image,
      synopsis,
    });
  } catch (err) {
    throwProviderError("Desisins", "getMeta", err);
  }
};
