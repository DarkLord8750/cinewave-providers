import {
  absUrl,
  cxxxGetHtml,
  extractDirectMediaFromText,
} from "../cxxxCommon";
import { resolveCxxxEmbeds } from "../extractors/cxxxEmbeds";
import { throwProviderError } from "../../providers/providerErrors";
import { ProviderType, Stream } from "../../providers/types";

const BASE_URL = "https://archivebate.com";
const PROVIDER_NAME = "Archivebate";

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
    const embeds: string[] = [];
    const seen = new Set<string>();
    const addEmbed = (raw: string) => {
      const normalized = raw.replace(/\\\//g, "/").replace(/mxdrop\.click/gi, "mixdrop.ag");
      const full = absUrl(normalized, link);
      if (full && !seen.has(full)) {
        seen.add(full);
        embeds.push(full);
      }
    };

    const re = /https?:\/\/[a-z0-9.-]*(?:mixdrop|mxdrop)\.[a-z]+\/e\/[a-z0-9]+/gi;
    let m: RegExpExecArray | null;
    while ((m = re.exec(html.replace(/\\\//g, "/"))) !== null) {
      addEmbed(m[0]);
    }

    const $ = providerContext.cheerio.load(html);
    $("iframe[src], iframe[data-src]").each((_: number, el: any) => {
      const src = $(el).attr("src") || $(el).attr("data-src") || "";
      if (src) addEmbed(src);
    });

    const direct = extractDirectMediaFromText(html, link, PROVIDER_NAME, `${BASE_URL}/`);
    if (direct.length > 0) return direct;

    if (embeds.length > 0) {
      return await resolveCxxxEmbeds(embeds, providerContext, `${BASE_URL}/`, signal);
    }

    // Note: Archivebate injects MixDrop embeds via Livewire after JS/age-gate rendering.
    return [];
  } catch (err) {
    throwProviderError(PROVIDER_NAME, "getStream", err);
  }
};
