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

const BASE_URL = "https://www.aznude.com";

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
      referer: `${BASE_URL}/`,
      signal,
    });
    const streams: Stream[] = [];
    const re = /\{\s*file:\s*"([^"]+)"(?:\s*,\s*label:\s*"([^"]*)")?/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(html)) !== null) {
      const file = absUrl(m[1].replace(/\\\//g, "/"), BASE_URL);
      const label = (m[2] || "").trim();
      if (!file || file.toLowerCase().endsWith(".json")) continue;

      let quality = inferQuality(label || file);
      let type = inferStreamType(file);
      if (label === "HD") {
        quality = "1080";
        type = "mp4";
      } else if (label === "HQ") {
        quality = "720";
        type = "mp4";
      } else if (label === "LQ") {
        quality = "360";
        type = "mp4";
      }

      streams.push({
        server: label ? `AZNude (${label})` : "AZNude",
        link: file,
        type,
        quality,
        headers: {
          "User-Agent": CXXX_UA,
          Referer: `${BASE_URL}/`,
        },
      });
    }

    if (streams.length === 0) {
      return extractDirectMediaFromText(html, link, "AZNude", `${BASE_URL}/`);
    }

    return dedupeCxxxStreams(streams);
  } catch (err) {
    handleCxxxStreamError("AzNude", err);
  }
};
