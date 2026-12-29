import { absUrl, cleanText, cxxxGetHtml, makeMovieMeta, parseOgMeta } from "../cxxxCommon";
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
    const title = cleanText($("h1.video-title").first().text()) || og.title || "YMaal";
    const description =
      cleanText($("div.description").first().text().replace(/^Description\s*/i, "")) ||
      og.description ||
      title;
    const streamLink = absUrl($("video source").first().attr("src") || "", link);
    return makeMovieMeta({
      title,
      link: streamLink || link,
      image: og.image,
      synopsis: description,
    });
  } catch (err) {
    throwProviderError("YMaal", "getMeta", err);
  }
};
