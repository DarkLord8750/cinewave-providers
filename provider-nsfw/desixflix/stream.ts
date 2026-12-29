import {
  CXXX_UA,
  absUrl,
  cxxxGetHtml,
  dedupeCxxxStreams,
  handleCxxxStreamError,
  inferQuality,
  inferStreamType,
} from "../cxxxCommon";
import { resolveCxxxEmbed } from "../extractors/cxxxEmbeds";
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
    let target = link;

    if (target.startsWith(BASE_URL)) {
      const html = await cxxxGetHtml(providerContext, target, { referer: `${BASE_URL}/`, signal });
      const $ = providerContext.cheerio.load(html);
      const embedUrl = absUrl(
        $('div.video-player > meta[itemprop="embedURL"], meta[itemprop="contentURL"]')
          .first()
          .attr("content") || "",
        target,
      );
      if (embedUrl) target = embedUrl;
    }

    if (/hotxseries/i.test(target) && /\.(?:m3u8|mp4|mkv|webm)(?:[?#]|$)/i.test(target)) {
      return dedupeCxxxStreams([
        {
          server: "HotxSeries",
          link: target,
          type: inferStreamType(target),
          quality: inferQuality(target),
          headers: { "User-Agent": CXXX_UA, Referer: `${BASE_URL}/` },
        },
      ]);
    }

    const label = /hotxseries/i.test(target)
      ? "HotxSeries"
      : /d0000d|dood|ds2/i.test(target)
        ? "DoodStream"
        : "DesiXFlix";
    const resolved = await resolveCxxxEmbed(target, providerContext, `${BASE_URL}/`, signal, label);
    return dedupeCxxxStreams(resolved);
  } catch (err) {
    handleCxxxStreamError("DesiXFlix", err);
  }
};
