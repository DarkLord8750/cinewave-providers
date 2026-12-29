import {
  CXXX_UA,
  absUrl,
  cxxxGet,
  dedupeCxxxStreams,
  extractDirectMediaFromText,
  extractSubtitlesFromText,
  getOrigin,
  inferQuality,
  inferStreamType,
  unpackAllPackedJs,
} from "../cxxxCommon";
import { ProviderContext, Stream } from "../../providers/types";

async function extractDood(
  url: string,
  providerContext: ProviderContext,
  signal?: AbortSignal,
  label = "DoodStream",
): Promise<Stream[]> {
  try {
    const embedUrl = url.replace(/\/d\//i, "/e/");
    const res = await cxxxGet(providerContext, embedUrl, {
      referer: `${getOrigin(embedUrl)}/`,
      signal,
    });
    if (res.status < 200 || res.status >= 400 || !res.text) return [];
    const base = getOrigin(res.url || embedUrl);
    const passMatch = /\/pass_md5\/[^'"\s]+/i.exec(res.text);
    if (!passMatch) {
      return extractDirectMediaFromText(res.text, res.url, label, `${base}/`);
    }
    const passUrl = `${base}${passMatch[0]}`;
    const tokenMatch = /token=([a-zA-Z0-9]+)/i.exec(passMatch[0]);
    const token = tokenMatch ? tokenMatch[1] : passMatch[0].split("/").pop() || "";
    const mediaRes = await cxxxGet(providerContext, passUrl, {
      referer: res.url || embedUrl,
      signal,
    });
    const prefix = mediaRes.text.trim();
    if (!/^https?:\/\//i.test(prefix)) return [];
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
    let rand = "";
    for (let i = 0; i < 10; i++) rand += chars[Math.floor(Math.random() * chars.length)];
    const finalUrl = `${prefix}${rand}?token=${token}&expiry=${Date.now()}`;
    return [
      {
        server: label,
        link: finalUrl,
        type: "mp4",
        quality: "720",
        headers: { Referer: `${base}/`, "User-Agent": CXXX_UA },
      },
    ];
  } catch {
    return [];
  }
}

async function extractStreamtape(
  url: string,
  providerContext: ProviderContext,
  signal?: AbortSignal,
  label = "Streamtape",
): Promise<Stream[]> {
  try {
    const embedUrl = url.replace(/\/v\//i, "/e/");
    const res = await cxxxGet(providerContext, embedUrl, {
      referer: `${getOrigin(embedUrl)}/`,
      signal,
    });
    if (res.status < 200 || res.status >= 400 || !res.text) return [];
    const lineMatch =
      /getElementById\(['"](?:robot|norobot|bot)link['"]\)\.innerHTML\s*=\s*(['"])(.*?)\1\s*\+\s*\((['"])(.*?)\3\)/i.exec(
        res.text,
      );
    if (!lineMatch) {
      return extractDirectMediaFromText(res.text, embedUrl, label);
    }
    const partA = lineMatch[2];
    const partB = lineMatch[4];
    const subMatch = /\.substring\((\d+)\)/i.exec(
      res.text.slice(lineMatch.index, lineMatch.index + 240),
    );
    const offset = subMatch ? parseInt(subMatch[1], 10) : 0;
    const raw = `${partA}${partB.slice(offset)}`;
    const link = raw.startsWith("//") ? `https:${raw}` : absUrl(raw, embedUrl);
    if (!/^https?:\/\//i.test(link)) return [];
    const finalLink = `${link}${link.includes("?") ? "&" : "?"}stream=1`;
    return [
      {
        server: label,
        link: finalLink,
        type: "mp4",
        quality: "720",
        headers: { Referer: embedUrl, "User-Agent": CXXX_UA },
      },
    ];
  } catch {
    return [];
  }
}

async function extractMixdrop(
  url: string,
  providerContext: ProviderContext,
  signal?: AbortSignal,
  label = "Mixdrop",
): Promise<Stream[]> {
  try {
    const embedUrl = url.replace(/\/f\//i, "/e/");
    const res = await cxxxGet(providerContext, embedUrl, {
      referer: `${getOrigin(embedUrl)}/`,
      signal,
    });
    if (res.status < 200 || res.status >= 400 || !res.text) return [];
    const unpacked = `${res.text}\n${unpackAllPackedJs(res.text)}`;
    const m = /MDCore\.wurl\s*=\s*["']([^"']+)["']/i.exec(unpacked);
    if (!m) {
      return extractDirectMediaFromText(unpacked, embedUrl, label);
    }
    const link = m[1].startsWith("//") ? `https:${m[1]}` : absUrl(m[1], embedUrl);
    if (!/^https?:\/\//i.test(link)) return [];
    return [
      {
        server: label,
        link,
        type: inferStreamType(link),
        quality: inferQuality(link),
        headers: { Referer: `${getOrigin(embedUrl)}/`, "User-Agent": CXXX_UA },
      },
    ];
  } catch {
    return [];
  }
}

async function extractPackedOrGenericEmbed(
  url: string,
  providerContext: ProviderContext,
  referer?: string,
  signal?: AbortSignal,
  label = "Server",
): Promise<Stream[]> {
  try {
    const res = await cxxxGet(providerContext, url, {
      referer: referer || `${getOrigin(url)}/`,
      signal,
    });
    if (res.status < 200 || res.status >= 400 || !res.text) return [];
    const streams = extractDirectMediaFromText(
      res.text,
      res.url || url,
      label,
      `${getOrigin(res.url || url)}/`,
    );
    const subs = extractSubtitlesFromText(res.text, res.url || url);
    if (subs) {
      for (const s of streams) {
        if (!s.subtitles) s.subtitles = subs;
      }
    }
    return streams;
  } catch {
    return [];
  }
}

export async function resolveCxxxEmbed(
  rawUrl: string,
  providerContext: ProviderContext,
  referer?: string,
  signal?: AbortSignal,
  label?: string,
): Promise<Stream[]> {
  const url = absUrl(rawUrl, referer || "");
  if (!url) return [];
  const lower = url.toLowerCase();

  if (/\.(?:m3u8|mp4|mkv|webm)(?:[?#]|$)/i.test(lower)) {
    const origin = getOrigin(referer || url);
    return [
      {
        server: label || "Direct",
        link: url,
        type: inferStreamType(url),
        quality: inferQuality(url),
        headers: {
          "User-Agent": CXXX_UA,
          ...(referer ? { Referer: referer } : origin ? { Referer: `${origin}/` } : {}),
          ...(origin ? { Origin: origin } : {}),
        },
      },
    ];
  }

  if (/dood\.|d000d\.|d0000d\.|do0od\.|ds2play\.|ds2video\./i.test(lower)) {
    return extractDood(url, providerContext, signal, label || "DoodStream");
  }
  if (/streamtape\.|strtape\.|stape\./i.test(lower)) {
    return extractStreamtape(url, providerContext, signal, label || "Streamtape");
  }
  if (/mixdrop\.|mdy48tn97\.|mixdroop\./i.test(lower)) {
    return extractMixdrop(url, providerContext, signal, label || "Mixdrop");
  }

  return extractPackedOrGenericEmbed(
    url,
    providerContext,
    referer,
    signal,
    label || "Embed",
  );
}

export async function resolveCxxxEmbeds(
  urls: string[],
  providerContext: ProviderContext,
  referer?: string,
  signal?: AbortSignal,
  label?: string,
  concurrency = 4,
): Promise<Stream[]> {
  const unique = Array.from(new Set(urls.filter(Boolean))).slice(0, 12);
  const buckets: Stream[][] = new Array(unique.length);
  let next = 0;
  const width = Math.max(1, Math.min(concurrency, unique.length));
  await Promise.all(
    Array.from({ length: width }, async () => {
      while (next < unique.length) {
        const i = next++;
        buckets[i] = await resolveCxxxEmbed(
          unique[i],
          providerContext,
          referer,
          signal,
          label,
        );
      }
    }),
  );
  return dedupeCxxxStreams(buckets.flat());
}
