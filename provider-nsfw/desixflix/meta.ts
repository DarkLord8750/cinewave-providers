import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  makeMovieMeta,
  parseOgMeta,
} from "../cxxxCommon";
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
    const poster = absUrl(
      $('div.video-player > meta[itemprop="thumbnailUrl"]').attr("content") || og.image,
      link,
    );
    const embedUrl = absUrl(
      $('div.video-player > meta[itemprop="embedURL"], meta[itemprop="contentURL"]')
        .first()
        .attr("content") || "",
      link,
    );
    const title = cleanText($("div#video-about div.more > h2").first().text()) || og.title;
    return makeMovieMeta({
      title,
      link: embedUrl || link,
      image: poster,
      synopsis: og.description,
    });
  } catch (err) {
    throwProviderError("DesiXFlix", "getMeta", err);
  }
};
