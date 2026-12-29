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

const BASE_URL = "https://en.paradisehill.cc";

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
    const cleanLink = String(link || "").replace(/\\\//g, "/").replace(/\\/g, "").trim();
    if (/\.(?:mp4|m3u8|mkv|webm)(?:[?#]|$)/i.test(cleanLink)) {
      return [
        {
          server: "Paradisehill",
          link: absUrl(cleanLink, BASE_URL),
          type: inferStreamType(cleanLink),
          quality: inferQuality(cleanLink),
          headers: {
            "User-Agent": CXXX_UA,
            Referer: `${BASE_URL}/`,
          },
        },
      ];
    }

    const html = await cxxxGetHtml(providerContext, cleanLink, {
      referer: `${BASE_URL}/`,
      signal,
    });
    const streams: Stream[] = [];
    const re = /"src"\s*:\s*"([^"]+?\.mp4[^"]*)"/gi;
    let m: RegExpExecArray | null;
    while ((m = re.exec(html)) !== null) {
      const u = absUrl(m[1].replace(/\\\//g, "/").replace(/\\/g, ""), BASE_URL);
      if (!u) continue;
      streams.push({
        server: "Paradisehill",
        link: u,
        type: inferStreamType(u),
        quality: inferQuality(u),
        headers: {
          "User-Agent": CXXX_UA,
          Referer: `${BASE_URL}/`,
        },
      });
    }
    if (streams.length > 0) return dedupeCxxxStreams(streams);
    return extractDirectMediaFromText(html, cleanLink, "Paradisehill", `${BASE_URL}/`);
  } catch (err) {
    handleCxxxStreamError("Paradisehill", err);
  }
};
