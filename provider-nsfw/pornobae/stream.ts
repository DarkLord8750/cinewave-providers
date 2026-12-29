import {
  absUrl,
  cxxxGetHtml,
  extractDirectMediaFromText,
} from "../cxxxCommon";
import { resolveCxxxEmbeds } from "../extractors/cxxxEmbeds";
import { throwProviderError } from "../../providers/providerErrors";
import { ProviderType, Stream } from "../../providers/types";

const BASE_URL = "https://pornobae.com";
const PROVIDER_NAME = "Pornobae";

export const getStream = async function ({
  link,
  signal,
  providerContext,
}: Parameters<ProviderType["GetStream"]>[0]): Promise<Stream[]> {
  try {
    const html = await cxxxGetHtml(providerContext, link, {
      referer: `${BASE_URL}/`,
      signal,
    });
    const $ = providerContext.cheerio.load(html);
    const iframes: string[] = [];
    const seen = new Set<string>();
    $("div.responsive-player iframe[src]").each((_: number, el: any) => {
      const src = absUrl($(el).attr("src"), link);
      if (src && !seen.has(src)) {
        seen.add(src);
        iframes.push(src);
      }
    });

    if (iframes.length > 0) {
      const resolved = await resolveCxxxEmbeds(iframes, providerContext, link, signal);
      if (resolved.length > 0) return resolved;
    }

    return extractDirectMediaFromText(html, link, PROVIDER_NAME, `${BASE_URL}/`);
  } catch (err) {
    throwProviderError(PROVIDER_NAME, "getStream", err);
  }
};
