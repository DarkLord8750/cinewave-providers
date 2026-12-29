import {
  CXXX_UA,
  absUrl,
  cxxxGetHtml,
  dedupeCxxxStreams,
  extractDirectMediaFromText,
  handleCxxxStreamError,
  inferStreamType,
} from "../cxxxCommon";
import { ProviderContext, Stream } from "../../providers/types";

const BASE_URL = "https://www.hentaicity.com";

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
    const headers = {
      "User-Agent": CXXX_UA,
      Referer: `${BASE_URL}/`,
    };

    const hlsSrc = absUrl(
      $('div#playerz video source[type="application/x-mpegURL"]').first().attr("src"),
      BASE_URL,
    );
    if (hlsSrc) {
      streams.push({
        server: "HentaiCity HLS",
        link: hlsSrc,
        type: "m3u8",
        quality: "auto",
        headers,
      });
    }

    const mp4Src = absUrl(
      $('meta[property="og:video:url"]').attr("content"),
      BASE_URL,
    );
    if (mp4Src) {
      streams.push({
        server: "HentaiCity MP4",
        link: mp4Src,
        type: inferStreamType(mp4Src, "mp4"),
        quality: "480",
        headers,
      });
    }

    if (streams.length === 0) {
      $("script").each((_: number, el: any) => {
        const scriptData = $(el).html() || "";
        if (!scriptData.includes("fluidPlayer(")) return;
        const m = /source\s*:\s*["']([^"']+\.m3u8[^"']*)["']/i.exec(scriptData);
        if (m?.[1]) {
          const url = absUrl(m[1], BASE_URL);
          if (url) {
            streams.push({
              server: "HentaiCity HLS",
              link: url,
              type: "m3u8",
              quality: "auto",
              headers,
            });
          }
        }
      });
    }

    if (streams.length === 0) {
      return extractDirectMediaFromText(html, link, "HentaiCity", `${BASE_URL}/`);
    }

    return dedupeCxxxStreams(streams);
  } catch (err) {
    handleCxxxStreamError("HentaiCity", err);
  }
}
