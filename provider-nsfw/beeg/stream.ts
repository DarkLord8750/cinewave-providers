import {
  CXXX_UA,
  absUrl,
  cleanText,
  cxxxGet,
  dedupeCxxxStreams,
  isCloudflareBlock,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { ProviderContext, Stream } from "../../providers/types";

const BASE = "https://beeg.porn";
const SEARCH_API = "https://api-search.xv-cdn.net";
const EMBED_BASE = "https://e.xv-cdn.net";
const XVIDEOS_BASE = "https://www.xvideos.com";
const PROVIDER = "Beeg";

function titleFromUrl(url: string): string {
  const slug = url.split("?")[0].replace(/\/+$/, "").split("/").pop() || "";
  return cleanText(slug.replace(/^\d+-/, "").replace(/-/g, " ")) || "Video";
}

function extractPlayerStreams(html: string): Stream[] {
  if (!html) return [];
  const headers: Record<string, string> = { Referer: `${XVIDEOS_BASE}/`, "User-Agent": CXXX_UA };
  const streams: Stream[] = [];

  const hls = /setVideoHLS\(['"]([^'"]+)['"]\)/.exec(html)?.[1];
  const high = /setVideoUrlHigh\(['"]([^'"]+)['"]\)/.exec(html)?.[1];
  const low = /setVideoUrlLow\(['"]([^'"]+)['"]\)/.exec(html)?.[1];

  if (hls) {
    streams.push({ server: `${PROVIDER} (HLS)`, link: hls, type: "m3u8", quality: "auto", headers });
  }
  if (high) {
    streams.push({ server: `${PROVIDER} (MP4 360p)`, link: high, type: "mp4", quality: "360", headers });
  }
  if (low) {
    streams.push({ server: `${PROVIDER} (MP4 240p)`, link: low, type: "mp4", quality: "240", headers });
  }
  return dedupeCxxxStreams(streams);
}

function findEncode(html: string): string {
  return (
    /embedframe\/([A-Za-z0-9]{6,20})/.exec(html)?.[1] ||
    /[?&]e=([A-Za-z0-9]{8,14})/.exec(html)?.[1] ||
    /"video_id_encode"\s*:\s*"([^"]+)"/.exec(html)?.[1] ||
    ""
  );
}

async function fetchEmbedframe(
  encode: string,
  referer: string,
  providerContext: ProviderContext,
  signal?: AbortSignal,
): Promise<Stream[]> {
  try {
    const res = await cxxxGet(providerContext, `${XVIDEOS_BASE}/embedframe/${encode}`, {
      referer,
      signal,
    });
    if (res.status < 200 || res.status >= 400 || !res.text) return [];
    return extractPlayerStreams(res.text);
  } catch {
    return [];
  }
}

async function fetchWrapper(
  videoId: string,
  encode: string,
  referer: string,
  providerContext: ProviderContext,
  signal?: AbortSignal,
): Promise<Stream[]> {
  try {
    const res = await cxxxGet(providerContext, `${EMBED_BASE}/?id=${videoId}&e=${encode}`, {
      referer,
      signal,
    });
    if (res.status < 200 || res.status >= 400 || !res.text) return [];
    const iframeMatch =
      /<iframe[^>]+src=["']([^"']*embedframe[^"']*)["']/i.exec(res.text) ||
      /(https?:\/\/[^"'\s<>]*embedframe\/[^"'\s<>]+)/i.exec(res.text);
    if (iframeMatch) {
      const playerUrl = absUrl(iframeMatch[1].replace(/&amp;/g, "&"), `${EMBED_BASE}/`);
      if (playerUrl) {
        const pRes = await cxxxGet(providerContext, playerUrl, { referer, signal });
        if (pRes.status >= 200 && pRes.status < 400 && pRes.text) {
          const found = extractPlayerStreams(pRes.text);
          if (found.length > 0) return found;
        }
      }
    }
    return extractPlayerStreams(res.text);
  } catch {
    return [];
  }
}

async function findEncodeViaSearch(
  videoId: string,
  pageHtml: string,
  link: string,
  providerContext: ProviderContext,
  signal?: AbortSignal,
): Promise<string> {
  const $ = pageHtml ? providerContext.cheerio.load(pageHtml) : null;
  const title = cleanText(($ ? $("h1").first().text() : "") || titleFromUrl(link));
  const words = title
    .split(/\s+/)
    .filter((w) => w.length > 3)
    .slice(0, 4)
    .join(" ");
  if (!words) return "";
  try {
    const res = await cxxxGet(
      providerContext,
      `${SEARCH_API}/search/?format=ajax&k=${encodeURIComponent(words)}&p=1`,
      { referer: `${BASE}/`, signal },
    );
    if (res.status < 200 || res.status >= 400 || !res.text) return "";
    const hitRe = new RegExp(`"video_id"\\s*:\\s*"?${videoId}"?\\s*,`);
    const hit = hitRe.exec(res.text);
    if (!hit) return "";
    const chunk = res.text.slice(hit.index + hit[0].length, hit.index + hit[0].length + 400);
    return /"video_id_encode"\s*:\s*"([^"]+)"/.exec(chunk)?.[1] || "";
  } catch {
    return "";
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
    const videoId =
      /\/xid\/(\d+)\//.exec(link)?.[1] || /\/play\/\d+-(\d+)\//.exec(link)?.[1] || "";
    let encode = /[?&]e=([A-Za-z0-9]+)/.exec(link)?.[1] || "";

    if (encode) {
      const direct = await fetchEmbedframe(encode, link, providerContext, signal);
      if (direct.length > 0) return direct;
    }

    let pageHtml = "";
    if (!encode) {
      const pageRes = await cxxxGet(providerContext, link, { referer: `${BASE}/`, signal });
      if (isCloudflareBlock(pageRes.status, pageRes.text)) {
        throw new Error("Cloudflare verification required for this source.");
      }
      pageHtml = pageRes.text || "";
      encode = findEncode(pageHtml);
    }

    if (encode) {
      if (videoId) {
        const wrapped = await fetchWrapper(videoId, encode, link, providerContext, signal);
        if (wrapped.length > 0) return wrapped;
      }
      const retry = await fetchEmbedframe(encode, link, providerContext, signal);
      if (retry.length > 0) return retry;
    }

    if (videoId) {
      const resolved = await findEncodeViaSearch(videoId, pageHtml, link, providerContext, signal);
      if (resolved) {
        const direct = await fetchEmbedframe(resolved, link, providerContext, signal);
        if (direct.length > 0) return direct;
        const wrapped = await fetchWrapper(videoId, resolved, link, providerContext, signal);
        if (wrapped.length > 0) return wrapped;
      }
      try {
        const metaRes = await cxxxGet(
          providerContext,
          `${SEARCH_API}/id/${videoId}/?format=ajax&e=${encode}`,
          { referer: `${BASE}/`, signal },
        );
        const preview = /"preview_url"\s*:\s*"([^"]+)"/.exec(metaRes.text || "")?.[1]?.replace(/\\\//g, "/");
        if (preview && /^https?:\/\//i.test(preview)) {
          return [
            {
              server: `${PROVIDER} (preview only)`,
              link: preview,
              type: "mp4",
              quality: "auto",
              headers: { Referer: `${BASE}/`, "User-Agent": CXXX_UA },
            },
          ];
        }
      } catch {
        // No preview available.
      }
    }

    return [];
  } catch (err) {
    throwProviderError(PROVIDER, "getStream", err);
  }
};
