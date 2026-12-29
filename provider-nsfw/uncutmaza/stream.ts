import {
  CXXX_UA,
  absUrl,
  cxxxGetHtml,
  dedupeCxxxStreams,
  extractDirectMediaFromText,
  handleCxxxStreamError,
  inferQuality,
  inferStreamType,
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
    const streams: Stream[] = [];
    const embeds: string[] = [];

    $("div.video-player").each((_: number, elem: any) => {
      const box = $(elem);
      const contentUrl = absUrl(box.find('meta[itemprop="contentURL"]').attr("content"), link);
      if (contentUrl) {
        streams.push({
          server: "UncutMaza",
          link: contentUrl,
          type: inferStreamType(contentUrl),
          quality: inferQuality(contentUrl),
          headers: { "User-Agent": CXXX_UA, Referer: link },
        });
      }
      const embedUrl = absUrl(box.find('meta[itemprop="embedURL"]').attr("content"), link);
      if (embedUrl) embeds.push(embedUrl);
    });

    if (streams.length > 0) return dedupeCxxxStreams(streams);
    if (embeds.length > 0) {
      const resolved = await resolveCxxxEmbeds(embeds, providerContext, link, signal, "UncutMaza");
      if (resolved.length > 0) return dedupeCxxxStreams(resolved);
    }
    return extractDirectMediaFromText(html, link, "UncutMaza", link);
  } catch (err) {
    handleCxxxStreamError("UncutMaza", err);
  }
};
