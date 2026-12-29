import {
  absUrl,
  cxxxGetHtml,
  extractDirectMediaFromText,
} from "../cxxxCommon";
import { resolveCxxxEmbeds } from "../extractors/cxxxEmbeds";
import { throwProviderError } from "../../providers/providerErrors";
import { ProviderType, Stream } from "../../providers/types";

const BASE_URL = "https://internetchicks.com";
const PROVIDER_NAME = "InternetChicks";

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
    const add = (raw: string) => {
      const full = absUrl(raw, link);
      if (full && !seen.has(full)) {
        seen.add(full);
        embeds.push(full);
      }
    };

    $("article > div > div > button").each((_: number, el: any) => {
      const onclick = $(el).attr("onclick") || "";
      const m = /playEmbed\('([^']+)'\)/.exec(onclick);
      if (m && m[1]) add(m[1]);
    });

    if (embeds.length === 0) {
      $("iframe[src], iframe[data-src]").each((_: number, el: any) => {
        add($(el).attr("src") || $(el).attr("data-src") || "");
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
