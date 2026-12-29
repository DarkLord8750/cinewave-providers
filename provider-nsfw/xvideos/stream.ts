import {
  CXXX_UA,
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxStreams,
  extractDirectMediaFromText,
  inferQuality,
  inferStreamType,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { ProviderContext, Stream } from "../../providers/types";

const BASE = "https://www.xvv1deos.com";
const PROVIDER = "xVideos";

export const getStream = async function ({
  link,
  signal,
  providerContext,
}: {
  link: string;
  type: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
  isDownload?: boolean;
}): Promise<Stream[]> {
  try {
    const html = await cxxxGetHtml(providerContext, link, { referer: `${BASE}/`, signal });
    const $ = providerContext.cheerio.load(html);
    const qualityBadge = cleanText($("div.video-hd-mark").first().text());
    const headers: Record<string, string> = { Referer: link, "User-Agent": CXXX_UA };
    const streams: Stream[] = [];

    const hlsMatch = /html5player\.setVideoHLS\s*\(\s*['"]([^'"]+)['"]\s*\)/i.exec(html);
    if (hlsMatch) {
      const u = absUrl(hlsMatch[1], link);
      if (u) {
        streams.push({
          server: `${PROVIDER} HLS`,
          link: u,
          type: inferStreamType(u, "m3u8"),
          quality: inferQuality(qualityBadge) !== "auto" ? inferQuality(qualityBadge) : "auto",
          headers,
        });
      }
    }

    const highMatch = /html5player\.setVideoUrlHigh\s*\(\s*['"]([^'"]+)['"]\s*\)/i.exec(html);
    if (highMatch) {
      const u = absUrl(highMatch[1], link);
      if (u) {
        streams.push({
          server: `${PROVIDER} High`,
          link: u,
          type: inferStreamType(u, "mp4"),
          quality: inferQuality(`${qualityBadge} ${u}`) !== "auto" ? inferQuality(`${qualityBadge} ${u}`) : "720",
          headers,
        });
      }
    }

    const lowMatch = /html5player\.setVideoUrlLow\s*\(\s*['"]([^'"]+)['"]\s*\)/i.exec(html);
    if (lowMatch) {
      const u = absUrl(lowMatch[1], link);
      if (u) {
        streams.push({
          server: `${PROVIDER} Low`,
          link: u,
          type: inferStreamType(u, "mp4"),
          quality: inferQuality(u) !== "auto" ? inferQuality(u) : "360",
          headers,
        });
      }
    }

    if (streams.length === 0) {
      return extractDirectMediaFromText(html, link, PROVIDER, link);
    }
    return dedupeCxxxStreams(streams);
  } catch (err) {
    throwProviderError(PROVIDER, "getStream", err);
  }
};
