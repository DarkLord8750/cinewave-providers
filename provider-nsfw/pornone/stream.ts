import {
  CXXX_UA,
  absUrl,
  cxxxGetHtml,
  dedupeCxxxStreams,
  extractDirectMediaFromText,
  inferQuality,
  inferStreamType,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { ProviderContext, Stream } from "../../providers/types";

const BASE = "https://pornone.com";
const PROVIDER = "PornOne";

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
    const headers: Record<string, string> = { Referer: `${BASE}/`, "User-Agent": CXXX_UA };
    const streams: Stream[] = [];

    $("#pornone-video-player source").each((_: number, elem: any) => {
      const el = $(elem);
      const src = absUrl(el.attr("src") || "", link);
      if (!src) return;
      const res = el.attr("res") || el.attr("label") || "";
      const quality = inferQuality(`${res} ${src}`);
      streams.push({
        server: quality !== "auto" ? `${PROVIDER} (${quality}p)` : PROVIDER,
        link: src,
        type: inferStreamType(src),
        quality,
        headers,
      });
    });

    if (streams.length === 0) {
      return extractDirectMediaFromText(html, link, PROVIDER, `${BASE}/`);
    }
    return dedupeCxxxStreams(streams);
  } catch (err) {
    throwProviderError(PROVIDER, "getStream", err);
  }
};
