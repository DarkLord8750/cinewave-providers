import {
  CXXX_UA,
  absUrl,
  cxxxGetHtml,
  dedupeCxxxStreams,
  extractDirectMediaFromText,
  handleCxxxStreamError,
  inferQuality,
  inferStreamType,
  parseJsonSafe,
} from "../cxxxCommon";
import { ProviderContext, Stream } from "../../providers/types";

const BASE_URL = "https://www.porn4fans.com";

export async function getStream({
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
    const headers = {
      "User-Agent": CXXX_UA,
      Referer: `${BASE_URL}/`,
    };
    if (/\.(?:mp4|m3u8|webm)(?:[?#]|$)/i.test(link)) {
      return dedupeCxxxStreams([
        {
          server: "Porn4fans",
          link,
          type: inferStreamType(link),
          quality: inferQuality(link),
          headers,
        },
      ]);
    }

    const html = await cxxxGetHtml(providerContext, link, {
      referer: `${BASE_URL}/`,
      signal,
    });
    const $ = providerContext.cheerio.load(html);
    const ldRaw = $('script[type="application/ld+json"]').first().html() || "";
    const ld = parseJsonSafe<{ contentUrl?: string }>(ldRaw);
    const contentUrl = absUrl(ld?.contentUrl || "", BASE_URL);
    if (contentUrl) {
      return dedupeCxxxStreams([
        {
          server: "Porn4fans",
          link: contentUrl,
          type: inferStreamType(contentUrl),
          quality: inferQuality(contentUrl),
          headers,
        },
      ]);
    }

    return extractDirectMediaFromText(html, link, "Porn4fans", `${BASE_URL}/`);
  } catch (err) {
    handleCxxxStreamError("Porn4fans", err);
  }
}
