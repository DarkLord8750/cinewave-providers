import {
  CXXX_UA,
  absUrl,
  cxxxGetHtml,
  cxxxGetJson,
  dedupeCxxxStreams,
  inferQuality,
  inferStreamType,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { ProviderContext, Stream } from "../../providers/types";

const BASE = "https://www.eporner.com";
const PROVIDER = "Eporner V2";

function hashToBase36(hash: string): string {
  if (hash.length < 32) return hash;
  const p1 = parseInt(hash.slice(0, 8), 16).toString(36);
  const p2 = parseInt(hash.slice(8, 16), 16).toString(36);
  const p3 = parseInt(hash.slice(16, 24), 16).toString(36);
  const p4 = parseInt(hash.slice(24, 32), 16).toString(36);
  return `${p1}${p2}${p3}${p4}`;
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
    const vidMatch =
      /EP\.video\.player\.vid\s*=\s*['"]([^'"]+)['"]/.exec(html) ||
      /\/video-([a-zA-Z0-9]+)\//.exec(link);
    const hashMatch = /EP\.video\.player\.hash\s*=\s*['"]([^'"]+)['"]/.exec(html);
    if (!vidMatch || !hashMatch) return [];

    const vid = vidMatch[1];
    const encodedHash = hashToBase36(hashMatch[1]);
    const apiUrl = `${BASE}/xhr/video/${encodeURIComponent(vid)}?hash=${encodeURIComponent(encodedHash)}`;
    const json = await cxxxGetJson<any>(providerContext, apiUrl, { referer: `${BASE}/`, signal });
    const mp4Sources = json?.sources?.mp4;
    const hlsSources = json?.sources?.hls;
    const headers: Record<string, string> = { Referer: `${BASE}/`, "User-Agent": CXXX_UA };
    const streams: Stream[] = [];

    if (mp4Sources && typeof mp4Sources === "object") {
      for (const key of Object.keys(mp4Sources)) {
        const entry = mp4Sources[key];
        const src = absUrl(entry?.src, `${BASE}/`);
        if (!src) continue;
        const label = String(entry?.labelShort || key || "").trim();
        streams.push({
          server: label ? `${PROVIDER} ${label}` : PROVIDER,
          link: src,
          type: inferStreamType(src, "mp4"),
          quality: inferQuality(`${label} ${key} ${src}`),
          headers,
        });
      }
    }

    if (hlsSources && typeof hlsSources === "object") {
      for (const key of Object.keys(hlsSources)) {
        const entry = hlsSources[key];
        const src = absUrl(entry?.src, `${BASE}/`);
        if (!src) continue;
        const label = String(entry?.labelShort || key || "HLS").trim();
        streams.push({
          server: `${PROVIDER} ${label}`,
          link: src,
          type: inferStreamType(src, "m3u8"),
          quality: inferQuality(`${label} ${key} ${src}`),
          headers,
        });
      }
    }

    return dedupeCxxxStreams(streams);
  } catch (err) {
    throwProviderError(PROVIDER, "getStream", err);
  }
};
