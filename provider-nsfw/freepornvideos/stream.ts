import {
  CXXX_UA,
  absUrl,
  buildCxxxHeaders,
  cxxxGetHtml,
  dedupeCxxxStreams,
  extractDirectMediaFromText,
  handleCxxxStreamError,
  inferQuality,
  inferStreamType,
} from "../cxxxCommon";
import { DEFAULT_REQUEST_TIMEOUT_MS } from "../../providers/http";
import { ProviderContext, Stream } from "../../providers/types";

const BASE_URL = "https://www.freepornvideos.xxx";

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
    const sources: { src: string; label: string }[] = [];
    $("video source").each((_: number, elem: any) => {
      const el = $(elem);
      const src = absUrl(el.attr("src"), BASE_URL);
      if (!src) return;
      sources.push({ src, label: String(el.attr("label") || "").trim() });
    });

    const streams: Stream[] = [];
    for (const s of sources) {
      let finalUrl = s.src;
      try {
        const res = await providerContext.axios.get(s.src, {
          headers: buildCxxxHeaders(s.src, { referer: link, signal }),
          maxRedirects: 0,
          timeout: DEFAULT_REQUEST_TIMEOUT_MS,
          signal,
          validateStatus: () => true,
        });
        const loc = res?.headers?.location || res?.headers?.Location;
        if (typeof loc === "string" && loc) {
          finalUrl = absUrl(loc, s.src) || s.src;
        }
      } catch {
        // Keep original src if redirect probe fails.
      }
      const quality = inferQuality(s.label || finalUrl);
      streams.push({
        server: quality !== "auto" ? `FPV (${quality}p)` : "FPV",
        link: finalUrl,
        type: inferStreamType(finalUrl),
        quality,
        headers: {
          "User-Agent": CXXX_UA,
          Referer: link,
        },
      });
    }

    if (streams.length === 0) {
      return extractDirectMediaFromText(html, link, "FPV", `${BASE_URL}/`);
    }

    return dedupeCxxxStreams(streams);
  } catch (err) {
    handleCxxxStreamError("FreePornVideos", err);
  }
}
