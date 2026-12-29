import {
  absUrl,
  cxxxGetHtml,
  makeMovieMeta,
  parseJsonSafe,
  parseOgMeta,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Info, ProviderContext } from "../../providers/types";

const BASE_URL = "https://www.porn4fans.com";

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
    const ldRaw = $('script[type="application/ld+json"]').first().html() || "";
    const ld = parseJsonSafe<{
      name?: string;
      thumbnailUrl?: string;
      description?: string;
    }>(ldRaw);

    const image = absUrl(ld?.thumbnailUrl || "", BASE_URL) || og.image;
    return makeMovieMeta({
      title: ld?.name || og.title,
      link,
      image,
      synopsis: ld?.description || og.description,
    });
  } catch (err) {
    throwProviderError("Porn4fans", "meta", err);
  }
}
