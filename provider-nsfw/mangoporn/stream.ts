import {
  absUrl,
  cxxxGetHtml,
  extractDirectMediaFromText,
} from "../cxxxCommon";
import { resolveCxxxEmbeds } from "../extractors/cxxxEmbeds";
import { throwProviderError } from "../../providers/providerErrors";
import { ProviderType, Stream } from "../../providers/types";

const BASE_URL = "https://mangoporn.net";
const PROVIDER_NAME = "Mangoporn";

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
    const embeds: string[] = [];
    const seen = new Set<string>();
    $("div#pettabs > ul a[href]").each((_: number, el: any) => {
      const href = absUrl($(el).attr("href"), link);
      if (href && !seen.has(href)) {
        seen.add(href);
        embeds.push(href);
      }
    });

    if (embeds.length === 0) {
      $("iframe[src], iframe[data-src]").each((_: number, el: any) => {
        const src = absUrl($(el).attr("src") || $(el).attr("data-src"), link);
        if (src && !seen.has(src)) {
          seen.add(src);
          embeds.push(src);
        }
      });
    }

    if (embeds.length > 0) {
      const resolved = await resolveCxxxEmbeds(embeds, providerContext, `${BASE_URL}/`, signal);
      if (resolved.length > 0) return resolved;
    }

    return extractDirectMediaFromText(html, link, PROVIDER_NAME, `${BASE_URL}/`);
  } catch (err) {
    throwProviderError(PROVIDER_NAME, "getStream", err);
  }
};
