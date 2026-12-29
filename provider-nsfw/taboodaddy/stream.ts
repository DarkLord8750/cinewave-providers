import {
  CXXX_UA,
  cxxxGetHtml,
  dedupeCxxxStreams,
  handleCxxxStreamError,
  inferQuality,
  inferStreamType,
} from "../cxxxCommon";
import type { ProviderContext, Stream } from "../../providers/types";

const BASE_URL = "https://taboodaddy.com";

const B64_CHARS =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function decodeBase64Utf8(input: string): string {
  const clean = input.replace(/[^A-Za-z0-9+/]/g, "");
  const bytes: number[] = [];
  for (let i = 0; i < clean.length; i += 4) {
    const c1 = B64_CHARS.indexOf(clean[i]);
    const c2 = B64_CHARS.indexOf(clean[i + 1]);
    const c3 = i + 2 < clean.length ? B64_CHARS.indexOf(clean[i + 2]) : -1;
    const c4 = i + 3 < clean.length ? B64_CHARS.indexOf(clean[i + 3]) : -1;
    if (c1 < 0 || c2 < 0) break;
    bytes.push((c1 << 2) | (c2 >> 4));
    if (c3 >= 0) {
      bytes.push(((c2 & 15) << 4) | (c3 >> 2));
      if (c4 >= 0) {
        bytes.push(((c3 & 3) << 6) | c4);
      }
    }
  }
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += String.fromCharCode(bytes[i]);
  }
  try {
    return decodeURIComponent(escape(out));
  } catch {
    return out;
  }
}

function decodePlayerTag(qRaw: string): string {
  try {
    const normalized = decodeURIComponent(qRaw)
      .replace(/ /g, "+")
      .replace(/-/g, "+")
      .replace(/_/g, "/")
      .replace(/=+$/, "");
    const decoded = decodeBase64Utf8(normalized);
    let tag = decoded;
    try {
      tag = decodeURIComponent(decoded);
    } catch {
      // Keep decoded text if not percent-encoded.
    }
    const m = /src=["']([^"']+\.(?:m3u8|mp4)[^"']*)["']/i.exec(tag);
    return m?.[1] ? m[1].replace(/&amp;/g, "&") : "";
  } catch {
    return "";
  }
}

function isAdHost(url: string): boolean {
  const u = url.toLowerCase();
  const blocked = [
    "doubleclick",
    "googlesyndication",
    "google-analytics",
    "googletagmanager",
    "exoclick",
    "juicyads",
    "popads",
    "onclickads",
    "adsco.re",
    "magsrv",
    "gammacdn.com/500x281",
    "cloudflareinsights",
    "facebook.net",
    "twitter.com/i/ads",
  ];
  return blocked.some((b) => u.includes(b));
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
    const $ = providerContext.cheerio.load(html);
    const candidates: string[] = [];
    const seen = new Set<string>();

    const add = (raw: string) => {
      const u = raw.replace(/&amp;/g, "&").trim();
      if (!/^https?:\/\//i.test(u) || isAdHost(u) || seen.has(u)) return;
      seen.add(u);
      candidates.push(u);
    };

    add(String($('meta[itemprop="contentUrl"]').attr("content") || ""));

    $("iframe[src]").each((_: number, el: any) => {
      const src = String($(el).attr("src") || "").replace(/&amp;/g, "&");
      const qMatch = /[?&]q=([^&]+)/.exec(src);
      if (qMatch?.[1]) add(decodePlayerTag(qMatch[1]));
    });

    const urlRe = /https?:\/\/[^\s"'<>\\]+\.(?:m3u8|mp4)[^\s"'<>\\]*/gi;
    let m: RegExpExecArray | null;
    while ((m = urlRe.exec(html)) !== null) {
      add(m[0]);
    }

    const streams: Stream[] = candidates.map((url, idx) => ({
      server: idx === 0 ? "Taboodaddy (HLS)" : `Taboodaddy (${idx + 1})`,
      link: url,
      type: inferStreamType(url),
      quality: inferQuality(url),
      // Do not send Referer: video.twimg.com rejects foreign Referer headers.
      headers: {
        "User-Agent": CXXX_UA,
        Origin: BASE_URL,
        Accept: "*/*",
      },
    }));

    return dedupeCxxxStreams(streams);
  } catch (err) {
    handleCxxxStreamError("Taboodaddy", err);
  }
};
