import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  makeMovieMeta,
  parseOgMeta,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Info, ProviderContext } from "../../providers/types";

const BASE_URL = "https://hentai.pro";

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
    const title = cleanText($("div.headline > h1").first().text() || og.title);
    const style = $("div.backdrop").first().attr("style") || "";
    const bgMatch = /url\(['"]?([^'")]+)['"]?\)/i.exec(style);
    const image = absUrl(bgMatch?.[1] || "", BASE_URL) || og.image;
    const synopsis =
      cleanText($("div.entry-content > p").first().text()) || og.description;

    return makeMovieMeta({
      title,
      link,
      image,
      synopsis,
    });
  } catch (err) {
    throwProviderError("HentaiPro", "meta", err);
  }
}
