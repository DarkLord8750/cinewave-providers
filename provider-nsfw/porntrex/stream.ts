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

const BASE = "https://www.porntrex.com";
const PROVIDER = "Porntrex";

function pickFlashvar(text: string, key: string): string {
  const re = new RegExp(`["']?${key}["']?\\s*[:=]\\s*['"]([^'"]+)['"]`, "i");
  const m = re.exec(text);
  return m ? m[1] : "";
}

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
    const scriptText =
      $("script")
        .toArray()
        .map((el: any) => $(el).html() || "")
        .find((t: string) => t.includes("var flashvars")) || html;

    const headers: Record<string, string> = { Referer: link, "User-Agent": CXXX_UA };
    const streams: Stream[] = [];
    const keys: [string, string][] = [
      ["video_url", "video_url_text"],
      ["video_alt_url", "video_alt_url_text"],
      ["video_alt_url2", "video_alt_url2_text"],
      ["video_alt_url3", "video_alt_url3_text"],
      ["video_alt_url4", "video_alt_url4_text"],
      ["video_alt_url5", "video_alt_url5_text"],
      ["video_alt_url6", "video_alt_url6_text"],
    ];

    for (const [urlKey, textKey] of keys) {
      const rawUrl = pickFlashvar(scriptText, urlKey).replace(/\\\//g, "/");
      if (!rawUrl) continue;
      if (rawUrl.startsWith("function/0/")) continue;
      const resolved = absUrl(rawUrl, link);
      if (!resolved) continue;
      const qText = pickFlashvar(scriptText, textKey);
      const quality = inferQuality(`${qText} ${resolved}`);
      streams.push({
        server: quality !== "auto" ? `${PROVIDER} (${quality}p)` : PROVIDER,
        link: resolved,
        type: inferStreamType(resolved),
        quality,
        headers,
      });
    }

    if (streams.length === 0) {
      return extractDirectMediaFromText(html, link, PROVIDER, link);
    }
    return dedupeCxxxStreams(streams);
  } catch (err) {
    throwProviderError(PROVIDER, "getStream", err);
  }
};
