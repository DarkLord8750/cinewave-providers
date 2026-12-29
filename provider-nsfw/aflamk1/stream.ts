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
import type { ProviderContext, Stream } from "../../providers/types";

const BASE_URL = "https://www.aflamk1.net";
const SITE_REFERER = `${BASE_URL}/`;

export const getStream = async ({
  link,
  signal,
  providerContext,
}: {
  link: string;
  type?: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Stream[]> => {
  try {
    const html = await cxxxGetHtml(providerContext, link, {
      referer: SITE_REFERER,
      signal,
    });
    const streams: Stream[] = [];
    const re = /(video_url|video_alt_url\d*)\s*:\s*'([^']+)'/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(html)) !== null) {
      const key = m[1];
      const rawUrl = m[2].replace(/\\\//g, "/").replace(/&amp;/g, "&").trim();
      if (!rawUrl || rawUrl.startsWith("function/")) continue;
      const fixed = absUrl(rawUrl, BASE_URL);
      if (!fixed) continue;
      const labelMatch = new RegExp(`${key}_text\\s*:\\s*'([^']*)'`).exec(html);
      const label = labelMatch ? labelMatch[1].trim() : "";
      const quality = inferQuality(label || fixed);
      streams.push({
        server: label ? `Aflamk1 (${label})` : "Aflamk1",
        link: fixed,
        type: inferStreamType(fixed),
        quality,
        headers: {
          "User-Agent": CXXX_UA,
          Referer: SITE_REFERER,
        },
      });
    }

    if (streams.length === 0) {
      return extractDirectMediaFromText(html, link, "Aflamk1", SITE_REFERER);
    }

    return dedupeCxxxStreams(streams);
  } catch (err) {
    handleCxxxStreamError("Aflamk1", err);
  }
};
