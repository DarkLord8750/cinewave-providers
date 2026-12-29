import {
  CXXX_UA,
  absUrl,
  cxxxGetHtml,
  dedupeCxxxStreams,
  handleCxxxStreamError,
  inferQuality,
  inferStreamType,
} from "../cxxxCommon";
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
    $("video source").each((_: number, elem: any) => {
      const el = $(elem);
      const src = absUrl(el.attr("src"), link);
      if (!src) return;
      const sizeAttr = String(el.attr("size") || "").trim();
      const quality = sizeAttr && /^\d+$/.test(sizeAttr) ? sizeAttr : inferQuality(src);
      streams.push({
        server: sizeAttr ? `HiWebXSeries (${sizeAttr}p)` : "HiWebXSeries",
        link: src,
        type: inferStreamType(src),
        quality,
        headers: {
          "User-Agent": CXXX_UA,
          Referer: link,
        },
      });
    });
    return dedupeCxxxStreams(streams);
  } catch (err) {
    handleCxxxStreamError("HiWebXSeries", err);
  }
};
