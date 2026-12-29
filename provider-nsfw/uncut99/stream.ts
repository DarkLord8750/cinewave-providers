import {
  absUrl,
  cxxxGetHtml,
  dedupeCxxxStreams,
  extractDirectMediaFromText,
  handleCxxxStreamError,
} from "../cxxxCommon";
import { resolveCxxxEmbeds } from "../extractors/cxxxEmbeds";
import type { ProviderContext, Stream } from "../../providers/types";
import { BASE_URL } from "./catalog";

export const getStream = async function ({
  link,
  signal,
  providerContext,
}: {
  link: string;
  type?: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
  isDownload?: boolean;
}): Promise<Stream[]> {
  try {
    if (!link) return [];
    const html = await cxxxGetHtml(providerContext, link, { referer: `${BASE_URL}/`, signal });
    const $ = providerContext.cheerio.load(html);
    const embeds: string[] = [];
    const metaEmbed = absUrl($('meta[itemprop="embedURL"]').attr("content"), link);
    if (metaEmbed) embeds.push(metaEmbed);
    const metaContent = absUrl($('meta[itemprop="contentURL"]').attr("content"), link);
    if (metaContent) embeds.push(metaContent);
    if (embeds.length === 0) {
      $("iframe[src]").each((_: number, el: any) => {
        const s = absUrl($(el).attr("src"), link);
        if (s) embeds.push(s);
      });
    }
    const resolved = await resolveCxxxEmbeds(embeds, providerContext, `${BASE_URL}/`, signal, "Uncut99");
    if (resolved.length > 0) return dedupeCxxxStreams(resolved);
    return extractDirectMediaFromText(html, link, "Uncut99", `${BASE_URL}/`);
  } catch (err) {
    handleCxxxStreamError("Uncut99", err);
  }
};
