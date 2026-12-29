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

const BASE_URL = "https://www.trendyporn.com";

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
    $("video source, source").each((_: number, elem: any) => {
      const el = $(elem);
      const src = absUrl(el.attr("src"), BASE_URL);
      if (!src || !/\.(?:mp4|m3u8|webm)(?:[?#]|$)/i.test(src)) return;
      const quality = inferQuality(el.attr("label") || src);
      streams.push({
        server: quality !== "auto" ? `TrendyPorn (${quality}p)` : "TrendyPorn",
        link: src,
        type: inferStreamType(src),
        quality,
        headers: {
          "User-Agent": CXXX_UA,
          Referer: `${BASE_URL}/`,
        },
      });
    });

    if (streams.length === 0) {
      return extractDirectMediaFromText(
        html,
        link,
        "TrendyPorn",
        `${BASE_URL}/`,
      );
    }

    return dedupeCxxxStreams(streams);
  } catch (err) {
    handleCxxxStreamError("TrendyPorn", err);
  }
}
