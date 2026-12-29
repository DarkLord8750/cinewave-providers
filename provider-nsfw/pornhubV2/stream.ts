import {
  CXXX_UA,
  absUrl,
  cxxxGetHtml,
  cxxxGetJson,
  dedupeCxxxStreams,
  extractDirectMediaFromText,
  inferQuality,
  inferStreamType,
  parseJsonSafe,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { ProviderContext, Stream } from "../../providers/types";

const BASE = "https://www.pornhub.com";
const COOKIE = "hasVisited=1; accessAgeDisclaimerPH=1";
const PROVIDER = "Pornhub V2";

function extractFlashvars(html: string): any | null {
  const m = /var\s+flashvars_\d+\s*=\s*(\{[\s\S]*?\})\s*;/.exec(html);
  if (m) return parseJsonSafe<any>(m[1]);
  const m2 = /flashvars[^=]*=\s*(\{[\s\S]*?"mediaDefinitions"[\s\S]*?\})\s*;/.exec(html);
  if (m2) return parseJsonSafe<any>(m2[1]);
  return null;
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
    const html = await cxxxGetHtml(providerContext, link, {
      referer: `${BASE}/`,
      cookie: COOKIE,
      signal,
    });
    const flashvars = extractFlashvars(html);
    const defs = Array.isArray(flashvars?.mediaDefinitions) ? flashvars.mediaDefinitions : [];
    const headers: Record<string, string> = { Referer: `${BASE}/`, "User-Agent": CXXX_UA };
    const streams: Stream[] = [];

    for (const def of defs) {
      const videoUrl = absUrl(def?.videoUrl, link);
      if (!videoUrl) continue;
      const format = String(def?.format || "").toLowerCase();
      const qRaw = Array.isArray(def?.quality) ? def.quality.join(",") : String(def?.quality || "");
      const quality = inferQuality(`${qRaw} ${videoUrl}`);

      if (def?.remote === true || /get_media/i.test(videoUrl)) {
        try {
          const remoteJson = await cxxxGetJson<any>(providerContext, videoUrl, {
            referer: link,
            cookie: COOKIE,
            signal,
          });
          if (Array.isArray(remoteJson)) {
            for (const entry of remoteJson) {
              const eUrl = absUrl(entry?.videoUrl, link);
              if (!eUrl) continue;
              const eq = inferQuality(`${entry?.quality || ""} ${eUrl}`);
              streams.push({
                server: eq !== "auto" ? `${PROVIDER} (${eq}p)` : PROVIDER,
                link: eUrl,
                type: inferStreamType(eUrl, entry?.format || format),
                quality: eq,
                headers,
              });
            }
            continue;
          }
        } catch {
          // Fall through and try direct URL if applicable.
        }
      }

      if (/\.(?:m3u8|mp4|webm|mkv)(?:[?#]|$)/i.test(videoUrl) || format === "hls" || format === "mp4") {
        streams.push({
          server: quality !== "auto" ? `${PROVIDER} (${quality}p)` : PROVIDER,
          link: videoUrl,
          type: inferStreamType(videoUrl, format === "hls" ? "m3u8" : format),
          quality,
          headers,
        });
      }
    }

    if (streams.length === 0) {
      return extractDirectMediaFromText(html, link, PROVIDER, `${BASE}/`);
    }
    return dedupeCxxxStreams(streams);
  } catch (err) {
    throwProviderError(PROVIDER, "getStream", err);
  }
};
