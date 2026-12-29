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
import { ProviderContext, Stream } from "../../providers/types";

const BASE_URL = "https://www.longvideos.xxx";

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
    const html = await cxxxGetHtml(providerContext, link, {
      referer: `${BASE_URL}/`,
      signal,
    });
    const $ = providerContext.cheerio.load(html);
    const streams: Stream[] = [];
    $("video.video-js > source, video source").each((_: number, elem: any) => {
      const el = $(elem);
      const src = absUrl(el.attr("src"), BASE_URL);
      if (!src) return;
      const label = String(el.attr("label") || "").trim();
      const quality = inferQuality(label || src);
      streams.push({
        server: quality !== "auto" ? `Longvideos (${quality}p)` : "Longvideos",
        link: src,
        type: inferStreamType(src),
        quality,
        headers: {
          "User-Agent": CXXX_UA,
          Referer: link,
        },
      });
    });

    if (streams.length === 0) {
      return extractDirectMediaFromText(
        html,
        link,
        "Longvideos",
        `${BASE_URL}/`,
      );
    }

    return dedupeCxxxStreams(streams);
  } catch (err) {
    handleCxxxStreamError("Longvideos", err);
  }
}
