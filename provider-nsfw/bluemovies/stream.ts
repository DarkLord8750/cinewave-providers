import {
  absUrl,
  cxxxGetHtml,
  extractDirectMediaFromText,
  parseJsonSafe,
} from "../cxxxCommon";
import { resolveCxxxEmbeds } from "../extractors/cxxxEmbeds";
import { throwProviderError } from "../../providers/providerErrors";
import { ProviderType, Stream } from "../../providers/types";

const BASE_URL = "https://xxxparodyhd.net";
const PROVIDER_NAME = "BluMovies";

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

    const rawServers = $("section.hlm[data-servers]").first().attr("data-servers") || "";
    const parsed = parseJsonSafe<Array<{ u?: string; l?: string }>>(rawServers);
    if (Array.isArray(parsed)) {
      for (const s of parsed) {
        const u = absUrl(String(s?.u || "").replace(/\\\//g, "/"), BASE_URL);
        if (u && !seen.has(u)) {
          seen.add(u);
          embeds.push(u);
        }
      }
    }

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
