import {
  CXXX_UA,
  cxxxGetHtml,
  dedupeCxxxStreams,
  handleCxxxStreamError,
  inferQuality,
  inferStreamType,
} from "../cxxxCommon";
import type { ProviderContext, Stream } from "../../providers/types";

const BASE_URL = "https://tabooporn.to";

function flashValue(html: string, key: string): string {
  const re = new RegExp(`\\b${key}\\s*:\\s*'([^']+)'`);
  const m = re.exec(html);
  return m?.[1]
    ? m[1].replace(/\\\//g, "/").replace(/&amp;/g, "&").trim()
    : "";
}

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
    const keys: [string, string, string][] = [
      ["video_alt_url2", "video_alt_url2_text", "1080p"],
      ["video_alt_url", "video_alt_url_text", "720p"],
      ["video_url", "video_url_text", "480p"],
    ];
    const streams: Stream[] = [];
    for (const [urlKey, labelKey, fallback] of keys) {
      const url = flashValue(html, urlKey);
      if (!/^https?:\/\//i.test(url)) continue;
      const label = flashValue(html, labelKey) || fallback;
      streams.push({
        server: `Tabooporn (${label})`,
        link: url,
        type: inferStreamType(url),
        quality: inferQuality(label),
        headers: {
          "User-Agent": CXXX_UA,
          Referer: `${BASE_URL}/`,
        },
      });
    }
    return dedupeCxxxStreams(streams);
  } catch (err) {
    handleCxxxStreamError("Tabooporn", err);
  }
};
