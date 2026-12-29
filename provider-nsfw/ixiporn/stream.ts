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
import { BASE_URL } from "./catalog";

const B64_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function decodeBase64Utf8(input: string): string {
  const clean = input.replace(/[^A-Za-z0-9+/=]/g, "").replace(/=+$/, "");
  const bytes: number[] = [];
  let buf = 0;
  let bits = 0;
  for (let i = 0; i < clean.length; i++) {
    const idx = B64_CHARS.indexOf(clean[i]);
    if (idx < 0) continue;
    buf = (buf << 6) | idx;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buf >> bits) & 0xff);
    }
  }
  let pct = "";
  for (let i = 0; i < bytes.length; i++) {
    pct += `%${bytes[i].toString(16).padStart(2, "0")}`;
  }
  try {
    return decodeURIComponent(pct);
  } catch {
    return String.fromCharCode(...bytes);
  }
}

function decodePlayerSources(pageBody: string, baseUrl: string): string[] {
  const sources: string[] = [];
  const re = /player-x\.php\?q=([A-Za-z0-9+/=]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(pageBody)) !== null) {
    try {
      const decoded = decodeBase64Utf8(m[1]);
      const tagIdx = decoded.indexOf("tag=");
      if (tagIdx < 0) continue;
      const rawTag = decoded.slice(tagIdx + 4).replace(/\+/g, " ");
      let tag = rawTag;
      try {
        tag = decodeURIComponent(rawTag);
      } catch {
        // Keep raw tag if partially encoded.
      }
      const srcRe = /<source\s+[^>]*src=["']([^"']+)["']/gi;
      let sm: RegExpExecArray | null;
      while ((sm = srcRe.exec(tag)) !== null) {
        const u = absUrl(sm[1], baseUrl);
        if (u) sources.push(u);
      }
    } catch {
      // Skip malformed player-x token.
    }
  }
  return sources;
}

export const getStream = async function ({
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
    if (!link) return [];
    const html = await cxxxGetHtml(providerContext, link, { referer: `${BASE_URL}/`, signal });
    const sources = decodePlayerSources(html, link);
    if (sources.length > 0) {
      return dedupeCxxxStreams(
        sources.map((src) => ({
          server: "ixiporn",
          link: src,
          type: inferStreamType(src),
          quality: inferQuality(src),
          headers: {
            "User-Agent": CXXX_UA,
            Referer: link,
          },
        })),
      );
    }
    return extractDirectMediaFromText(html, link, "ixiporn", link);
  } catch (err) {
    handleCxxxStreamError("ixiporn", err);
  }
};
