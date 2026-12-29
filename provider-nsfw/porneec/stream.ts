import {
  CXXX_UA,
  absUrl,
  cxxxGet,
  dedupeCxxxStreams,
  inferQuality,
  inferStreamType,
  isCloudflareBlock,
} from "../cxxxCommon";
import { resolveCxxxEmbeds } from "../extractors/cxxxEmbeds";
import { throwProviderError } from "../../providers/providerErrors";
import { ProviderType, Stream } from "../../providers/types";

const BASE_URL = "https://porneec.com";
const PROVIDER_NAME = "Porneec";

const AD_HOSTS = [
  "doubleclick",
  "googlesyndication",
  "exoclick",
  "juicyads",
  "popads",
  "onclickads",
  "cloudflareinsights",
  "sagaplayer.com/ads",
];

function isAdHost(url: string): boolean {
  const u = url.toLowerCase();
  return AD_HOSTS.some((h) => u.includes(h));
}

function base64DecodePure(input: string): string {
  const alphabet =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const cleaned = input.replace(/[^A-Za-z0-9+/=]/g, "");
  const bytes: number[] = [];
  for (let i = 0; i < cleaned.length; i += 4) {
    const c1 = alphabet.indexOf(cleaned[i]);
    const c2 = alphabet.indexOf(cleaned[i + 1]);
    const c3 = cleaned[i + 2] === "=" ? -1 : alphabet.indexOf(cleaned[i + 2]);
    const c4 = cleaned[i + 3] === "=" ? -1 : alphabet.indexOf(cleaned[i + 3]);
    if (c1 < 0 || c2 < 0) break;
    bytes.push((c1 << 2) | (c2 >> 4));
    if (c3 >= 0) bytes.push(((c2 & 15) << 4) | (c3 >> 2));
    if (c4 >= 0) bytes.push(((c3 & 3) << 6) | c4);
  }
  let pct = "";
  for (let i = 0; i < bytes.length; i++) {
    pct += `%${bytes[i].toString(16).padStart(2, "0")}`;
  }
  try {
    return decodeURIComponent(pct);
  } catch {
    return bytes.map((b) => String.fromCharCode(b)).join("");
  }
}

function decodePlayerTag(qRaw: string): string | null {
  try {
    const normalized = decodeURIComponent(qRaw.replace(/\+/g, " "))
      .replace(/ /g, "+")
      .replace(/-/g, "+")
      .replace(/_/g, "/")
      .replace(/=+$/, "");
    const padLen = (4 - (normalized.length % 4)) % 4;
    const padded = normalized + "=".repeat(padLen);
    const decoded = base64DecodePure(padded);
    let tag = decoded;
    try {
      tag = decodeURIComponent(decoded.replace(/\+/g, " "));
    } catch {
      // Keep raw decoded text if not fully percent-encoded.
    }
    const m = /src=["']([^"']+\.(?:m3u8|mp4)[^"']*)["']/i.exec(tag);
    return m ? m[1].replace(/&amp;/g, "&") : null;
  } catch {
    return null;
  }
}

export const getStream = async function ({
  link,
  signal,
  providerContext,
}: Parameters<ProviderType["GetStream"]>[0]): Promise<Stream[]> {
  try {
    const res = await cxxxGet(providerContext, link, {
      referer: `${BASE_URL}/`,
      signal,
    });
    const html = res.text;
    const hasMarkup =
      /<html/i.test(html) &&
      (html.includes("thumb-block") ||
        html.includes("player-x.php") ||
        html.includes("wp-content") ||
        /<iframe/i.test(html));
    if (!hasMarkup && isCloudflareBlock(res.status, html)) {
      throw new Error("Cloudflare verification required for this source.");
    }
    const $ = providerContext.cheerio.load(html);
    const candidates: string[] = [];
    const seen = new Set<string>();
    const addCandidate = (raw: string) => {
      const full = absUrl(raw, link);
      if (!full || isAdHost(full) || seen.has(full)) return;
      seen.add(full);
      candidates.push(full);
    };

    const iframes: string[] = [];
    $("iframe[src]").each((_: number, el: any) => {
      const src = ($(el).attr("src") || "").replace(/&amp;/g, "&").trim();
      if (src) iframes.push(src);
      const qm = /[?&]q=([^&]+)/.exec(src);
      if (qm && qm[1]) {
        const media = decodePlayerTag(qm[1]);
        if (media) addCandidate(media);
      }
    });

    $("video source[src], video[src]").each((_: number, el: any) => {
      const src = ($(el).attr("src") || $(el).attr("data-src") || "").trim();
      if (/^https?:\/\//i.test(src)) addCandidate(src);
    });

    if (candidates.length === 0) {
      const re = /https?:\/\/[^\s"'<>\\]+\.(?:mp4|m3u8)[^\s"'<>\\]*/gi;
      let m: RegExpExecArray | null;
      while ((m = re.exec(html)) !== null) {
        addCandidate(m[0].replace(/&amp;/g, "&"));
      }
    }

    if (candidates.length > 0) {
      return dedupeCxxxStreams(
        candidates.map((url, idx) => ({
          server: idx === 0 ? PROVIDER_NAME : `${PROVIDER_NAME} (${idx + 1})`,
          link: url,
          type: inferStreamType(url),
          quality: inferQuality(url),
          headers: { Referer: `${BASE_URL}/`, "User-Agent": CXXX_UA },
        })),
      );
    }

    if (iframes.length > 0) {
      return await resolveCxxxEmbeds(iframes, providerContext, `${BASE_URL}/`, signal);
    }
    return [];
  } catch (err) {
    throwProviderError(PROVIDER_NAME, "getStream", err);
  }
};
