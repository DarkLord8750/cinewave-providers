import {
  CXXX_UA,
  absUrl,
  cxxxGetHtml,
  dedupeCxxxStreams,
  extractDirectMediaFromText,
  inferStreamType,
  parseJsonSafe,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { ProviderContext, Stream } from "../../providers/types";

const BASE = "https://www.pornhits.com";
const PROVIDER = "PornHits";

// Exact Cyrillic homoglyph alphabet from Kotlin source (А, В, С, Е, М are Cyrillic).
const CUSTOM_B64 = "АВСDЕFGHIJKLМNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789.,~";

function customBase64Decode(encoded: string): string {
  const sanitized = encoded.replace(/[^АВСЕМA-Za-z0-9.,~]/g, "");
  let out = "";
  let i = 0;
  while (i + 3 < sanitized.length) {
    const c1 = CUSTOM_B64.indexOf(sanitized[i++]);
    const c2 = CUSTOM_B64.indexOf(sanitized[i++]);
    const c3 = CUSTOM_B64.indexOf(sanitized[i++]);
    const c4 = CUSTOM_B64.indexOf(sanitized[i++]);
    if (c1 < 0 || c2 < 0 || c3 < 0 || c4 < 0) break;

    const b1 = (c1 << 2) | (c2 >> 4);
    const b2 = ((15 & c2) << 4) | (c3 >> 2);
    const b3 = ((3 & c3) << 6) | c4;
    out += String.fromCharCode(b1);
    if (c3 !== 64) out += String.fromCharCode(b2);
    if (c4 !== 64) out += String.fromCharCode(b3);
  }
  try {
    return decodeURIComponent(out);
  } catch {
    return out;
  }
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
    const script =
      $("script")
        .toArray()
        .map((el: any) => $(el).html() || "")
        .find((t: string) => t.includes("let vpage_data")) || "";

    const isVHQ = script.includes("VHQ");
    const initMatch = /window\.initPlayer\((.*])\);/.exec(script);
    const encodedMatch = initMatch ? /'([^']+)',/.exec(initMatch[1]) : null;
    if (!encodedMatch) {
      return extractDirectMediaFromText(html, link, PROVIDER, `${BASE}/`);
    }

    const decoded = customBase64Decode(encodedMatch[1]);
    const videos = parseJsonSafe<any[]>(decoded);
    if (!Array.isArray(videos)) {
      return extractDirectMediaFromText(html, link, PROVIDER, `${BASE}/`);
    }

    const headers: Record<string, string> = { Referer: `${BASE}/`, "User-Agent": CXXX_UA };
    const streams: Stream[] = [];

    for (const video of videos) {
      const format = String(video?.format || "").toLowerCase();
      const rawUrl = String(video?.video_url || "");
      if (!rawUrl) continue;
      let decodedUrl = customBase64Decode(rawUrl);
      let quality = "auto";
      if (format.includes("lq")) quality = "480";
      if (format.includes("hq")) quality = "720";
      if (isVHQ) {
        decodedUrl = `${decodedUrl}&f=video.m3u8`;
        quality = "auto";
      }
      const finalUrl = absUrl(decodedUrl, link);
      if (!finalUrl) continue;
      streams.push({
        server: quality !== "auto" ? `${PROVIDER} (${quality}p)` : PROVIDER,
        link: finalUrl,
        type: inferStreamType(finalUrl, isVHQ ? "m3u8" : undefined),
        quality,
        headers,
      });
      if (isVHQ) break;
    }

    return dedupeCxxxStreams(streams);
  } catch (err) {
    throwProviderError(PROVIDER, "getStream", err);
  }
};
