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
    $("#my-video source").each((_: number, elem: any) => {
      const src = absUrl($(elem).attr("src"), link);
      if (!src) return;
      streams.push({
        server: "Xmaza",
        link: src,
        type: inferStreamType(src),
        quality: inferQuality(src),
        headers: { "User-Agent": CXXX_UA, Referer: link },
      });
    });
    if (streams.length > 0) return dedupeCxxxStreams(streams);
    return extractDirectMediaFromText(html, link, "Xmaza", link);
  } catch (err) {
    handleCxxxStreamError("Xmaza", err);
  }
};
