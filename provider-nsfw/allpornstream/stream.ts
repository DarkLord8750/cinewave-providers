import {
  CXXX_UA,
  absUrl,
  cxxxGet,
  cxxxGetHtml,
  dedupeCxxxStreams,
  extractDirectMediaFromText,
  getOrigin,
  inferQuality,
  inferStreamType,
} from "../cxxxCommon";
import { resolveCxxxEmbed } from "../extractors/cxxxEmbeds";
import { throwProviderError } from "../../providers/providerErrors";
import { ProviderContext, ProviderType, Stream } from "../../providers/types";

const BASE_URL = "https://allpornstream.com";
const PROVIDER_NAME = "AllPornStream";

async function extractBigwarp(
  url: string,
  providerContext: ProviderContext,
  signal?: AbortSignal,
): Promise<Stream[]> {
  try {
    const res = await cxxxGet(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    if (res.status < 200 || res.status >= 400 || !res.text) return [];
    const streams: Stream[] = [];
    const re = /file:\s*['"]([^'"]+)['"]\s*,\s*label:\s*['"]([^'"]+)['"]/gi;
    let m: RegExpExecArray | null;
    while ((m = re.exec(res.text)) !== null) {
      const mediaUrl = absUrl(m[1], url);
      if (!mediaUrl) continue;
      const label = m[2].trim();
      const qMatch = /\d+x(\d+)/i.exec(label);
      const quality = qMatch ? qMatch[1] : inferQuality(label);
      streams.push({
        server: `Bigwarp (${quality !== "auto" ? `${quality}p` : label})`,
        link: mediaUrl,
        type: inferStreamType(mediaUrl),
        quality,
        headers: { Referer: url, "User-Agent": CXXX_UA },
      });
    }
    return streams.length > 0
      ? streams
      : extractDirectMediaFromText(res.text, url, "Bigwarp", `${getOrigin(url)}/`);
  } catch {
    return [];
  }
}

async function extractDsvplay(
  url: string,
  providerContext: ProviderContext,
  signal?: AbortSignal,
): Promise<Stream[]> {
  try {
    const embedUrl = url.replace(/\/d\//i, "/e/");
    const res = await cxxxGet(providerContext, embedUrl, {
      referer: `${BASE_URL}/`,
      signal,
    });
    if (res.status < 200 || res.status >= 400 || !res.text) return [];
    const base = getOrigin(res.url || embedUrl);
    const passMatch = /\/pass_md5\/[^'"\s]+/i.exec(res.text);
    if (!passMatch) {
      return extractDirectMediaFromText(res.text, res.url || embedUrl, "Dsvplay", `${base}/`);
    }
    const tokenMatch = /token=([a-zA-Z0-9]+)/i.exec(passMatch[0]);
    const token = tokenMatch ? tokenMatch[1] : passMatch[0].split("/").pop() || "";
    const mediaRes = await cxxxGet(providerContext, `${base}${passMatch[0]}`, {
      referer: res.url || embedUrl,
      signal,
    });
    const prefix = mediaRes.text.trim();
    if (!/^https?:\/\//i.test(prefix)) return [];
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
    let rand = "";
    for (let i = 0; i < 10; i++) rand += chars[Math.floor(Math.random() * chars.length)];
    return [
      {
        server: "Dsvplay",
        link: `${prefix}${rand}?token=${token}&expiry=${Date.now()}`,
        type: "mp4",
        quality: "720",
        headers: { Referer: `${base}/`, "User-Agent": CXXX_UA },
      },
    ];
  } catch {
    return [];
  }
}

export const getStream = async function ({
  link,
  signal,
  providerContext,
}: Parameters<ProviderType["GetStream"]>[0]): Promise<Stream[]> {
  try {
    const html = await cxxxGetHtml(providerContext, link, {
      referer: `${BASE_URL}/`,
      signal,
    });
    const embedUrls: string[] = [];
    const seen = new Set<string>();
    const re = /embed_?[uU]rl\\?"\s*:\s*\\?"(https?:[^\\"]+)/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(html)) !== null) {
      const u = m[1].replace(/\\\//g, "/").replace(/\\u0026/gi, "&").trim();
      if (u && !seen.has(u)) {
        seen.add(u);
        embedUrls.push(u);
      }
    }

    const targets = embedUrls.slice(0, 12);
    const buckets: Stream[][] = await Promise.all(
      targets.map(async (u) => {
        const lower = u.toLowerCase();
        if (lower.includes("bigwarp.")) {
          return extractBigwarp(u, providerContext, signal);
        }
        if (lower.includes("dsvplay.")) {
          return extractDsvplay(u, providerContext, signal);
        }
        return resolveCxxxEmbed(u, providerContext, `${BASE_URL}/`, signal);
      }),
    );

    const out = dedupeCxxxStreams(buckets.flat());
    if (out.length > 0) return out;
    return extractDirectMediaFromText(html, link, PROVIDER_NAME, `${BASE_URL}/`);
  } catch (err) {
    throwProviderError(PROVIDER_NAME, "getStream", err);
  }
};
