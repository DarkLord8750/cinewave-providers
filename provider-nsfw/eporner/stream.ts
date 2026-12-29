import type { ProviderContext, Stream, StreamThumbnails } from "../../providers/types";
import {
  DEFAULT_REQUEST_TIMEOUT_MS,
  getApiHeaders,
  isCloudflareChallenge,
  safeJsonParse,
} from "../../providers/http";
import { throwProviderError } from "../../providers/providerErrors";
import {
  BASE_URL,
  REQUEST_HEADERS,
  extractVideoId,
  normalizeUrl,
} from "./posts";

const STREAM_HEADERS = {
  "User-Agent": REQUEST_HEADERS["User-Agent"],
  Referer: `${BASE_URL}/`,
  Origin: BASE_URL,
};

type XhrSourceEntry = {
  src?: string;
  labelShort?: string;
  type?: string;
};

type XhrVideoResponse = {
  sources?: {
    mp4?: Record<string, XhrSourceEntry>;
    hls?: Record<string, XhrSourceEntry>;
  };
};

/** Converts EPorner's 32-char hex video hash into the 4-chunk base36 query hash. */
export function calcHash(hexHash: string): string {
  const clean = String(hexHash || "").trim().toLowerCase();
  if (!/^[0-9a-f]{32}$/.test(clean)) return "";
  let out = "";
  for (let i = 0; i < 32; i += 8) {
    out += parseInt(clean.slice(i, i + 8), 16).toString(36);
  }
  return out;
}

function extractPlayerParams(
  html: string,
  fallbackUrl: string,
): { vid: string; hash: string } {
  const vidMatch =
    html.match(/EP\.video\.player\.vid\s*=\s*['"]([A-Za-z0-9]+)['"]/i) ||
    html.match(/["']vid["']\s*[:=]\s*['"]([A-Za-z0-9]+)['"]/i);
  const hashMatch =
    html.match(/EP\.video\.player\.hash\s*=\s*['"]([0-9a-f]{32})['"]/i) ||
    html.match(/\bhash\s*[:=]\s*['"]([0-9a-f]{32})['"]/i);

  const vid = vidMatch?.[1] || extractVideoId(fallbackUrl);
  const hash = hashMatch?.[1] || "";
  return { vid, hash };
}

function isMediaUrl(url: string): boolean {
  if (!/^https?:\/\//i.test(url)) return false;
  if (/\.html?(?:[?#]|$)/i.test(url)) return false;
  return true;
}

function parseQualityHeight(label: string): number {
  const match = String(label || "").match(/(\d{3,4})p?/i);
  return match ? Number.parseInt(match[1], 10) : 0;
}

function normalizeQuality(label: string): string {
  const height = parseQualityHeight(label);
  if (height > 0) return `${height}p`;
  return String(label || "auto").toLowerCase() === "auto" ? "auto" : String(label);
}

interface RankedStream {
  stream: Stream;
  height: number;
  isAv1: boolean;
  isHls: boolean;
}

function extractSeekbarThumbnails(html: string): StreamThumbnails | undefined {
  const directVttMatch = html.match(
    /https?:\/\/[^\s"'<>]+\/vtt\/(\d+)\/tiles\.vtt(?:\?[^\s"'<>]*)?/i,
  );
  const directSpriteMatch = html.match(
    /https?:\/\/[^\s"'<>]+\/thumbs\/static\d+\/[^\s"'<>]+\/tiles\.jpg(?:\?[^\s"'<>]*)?/i,
  );

  const fidMatch =
    directVttMatch ||
    html.match(/EP\.video\.player\.videoFID\s*=\s*['"]?(\d+)['"]?/i) ||
    html.match(/\/xhr\/video-heatmap\/(\d+)\//i) ||
    html.match(/\/vtt\/(\d+)\/tiles\.vtt/i) ||
    html.match(/\/thumbs\/static\d+\/(?:\d+\/)+(\d+)\//i);

  const videoFid = fidMatch?.[1] || "";
  const vttUrl = directVttMatch
    ? directVttMatch[0].replace(/&amp;/g, "&")
    : videoFid
      ? `${BASE_URL}/vtt/${videoFid}/tiles.vtt`
      : "";

  let spriteUrl = directSpriteMatch
    ? directSpriteMatch[0].replace(/&amp;/g, "&")
    : "";

  if (!spriteUrl && videoFid) {
    const thumbDirRegex = new RegExp(
      `(https?:\\/\\/[^\\s"'<>]+\\/thumbs\\/static\\d+\\/(?:\\d+\\/)+${videoFid}\\/)`,
      "i",
    );
    const thumbDirMatch = html.match(thumbDirRegex);
    if (thumbDirMatch?.[1]) {
      spriteUrl = `${thumbDirMatch[1]}tiles.jpg`;
    }
  }

  if (!vttUrl && !spriteUrl) return undefined;

  return {
    type: vttUrl ? "vtt" : "sprite",
    url: vttUrl || spriteUrl,
    ...(vttUrl && spriteUrl ? { spriteUrl } : {}),
    headers: STREAM_HEADERS,
  };
}

function parseXhrSources(
  payload: XhrVideoResponse | null,
  thumbnails?: StreamThumbnails,
): RankedStream[] {
  if (!payload?.sources) return [];
  const seen = new Set<string>();
  const ranked: RankedStream[] = [];

  const mp4Map = payload.sources.mp4;
  if (mp4Map && typeof mp4Map === "object") {
    for (const [rawLabel, entry] of Object.entries(mp4Map)) {
      const src = normalizeUrl(entry?.src || "");
      if (!src || !isMediaUrl(src) || seen.has(src)) continue;
      seen.add(src);
      const label = entry?.labelShort || rawLabel;
      const height = parseQualityHeight(label) || parseQualityHeight(rawLabel);
      const isAv1 = /av1/i.test(rawLabel) || /av1/i.test(src);
      const quality = normalizeQuality(label || rawLabel);
      ranked.push({
        stream: {
          server: `Eporner MP4 (${quality}${isAv1 ? " AV1" : ""})`,
          link: src,
          type: "mp4",
          quality,
          headers: STREAM_HEADERS,
          ...(thumbnails ? { thumbnails } : {}),
        },
        height,
        isAv1,
        isHls: false,
      });
    }
  }

  const hlsMap = payload.sources.hls;
  if (hlsMap && typeof hlsMap === "object") {
    for (const [rawLabel, entry] of Object.entries(hlsMap)) {
      const src = normalizeUrl(entry?.src || "");
      if (!src || !isMediaUrl(src) || seen.has(src)) continue;
      seen.add(src);
      const quality = normalizeQuality(entry?.labelShort || rawLabel);
      const height = parseQualityHeight(quality);
      ranked.push({
        stream: {
          server: `Eporner HLS (${quality})`,
          link: src,
          type: "m3u8",
          quality,
          headers: STREAM_HEADERS,
          ...(thumbnails ? { thumbnails } : {}),
        },
        height,
        isAv1: /av1/i.test(rawLabel) || /av1/i.test(src),
        isHls: true,
      });
    }
  }

  return ranked;
}

function sortStreams(ranked: RankedStream[], isDownload?: boolean): Stream[] {
  return [...ranked]
    .sort((a, b) => {
      if (isDownload) {
        if (a.isHls !== b.isHls) return a.isHls ? 1 : -1;
      } else {
        if (a.isHls !== b.isHls) return a.isHls ? -1 : 1;
      }
      if (a.isAv1 !== b.isAv1) return a.isAv1 ? 1 : -1;
      return b.height - a.height;
    })
    .map((item) => item.stream);
}

export async function getStream({
  link,
  signal,
  isDownload,
  providerContext,
}: {
  link: string;
  type?: string;
  signal?: AbortSignal;
  isDownload?: boolean;
  providerContext: ProviderContext;
}): Promise<Stream[]> {
  try {
    const { axios } = providerContext;
    const normalizedLink = normalizeUrl(link) || link;

    const pageRes = await axios.get<string>(normalizedLink, {
      headers: REQUEST_HEADERS,
      timeout: DEFAULT_REQUEST_TIMEOUT_MS,
      signal,
    });
    if (isCloudflareChallenge(pageRes)) {
      throw new Error("Eporner returned a Cloudflare challenge");
    }

    const html = typeof pageRes?.data === "string" ? pageRes.data : "";
    const thumbnails = extractSeekbarThumbnails(html);
    const { vid, hash } = extractPlayerParams(html, normalizedLink);

    if (vid && hash) {
      const encodedHash = calcHash(hash);
      if (encodedHash) {
        const xhrUrl =
          `${BASE_URL}/xhr/video/${encodeURIComponent(vid)}` +
          `?hash=${encodeURIComponent(encodedHash)}` +
          `&domain=www.eporner.com&pixelRatio=1&playerWidth=0&playerHeight=0` +
          `&fallback=false&embed=false&supportedFormats=hls,mp4`;

        const xhrRes = await axios.get<unknown>(xhrUrl, {
          headers: getApiHeaders(providerContext, { Referer: normalizedLink }),
          timeout: DEFAULT_REQUEST_TIMEOUT_MS,
          signal,
        });
        if (isCloudflareChallenge(xhrRes)) {
          throw new Error("Eporner XHR returned a Cloudflare challenge");
        }
        const payload = safeJsonParse<XhrVideoResponse>(xhrRes?.data);
        const ranked = parseXhrSources(payload, thumbnails);
        if (ranked.length > 0) {
          return sortStreams(ranked, isDownload);
        }
      }
    }

    // Fallback: direct media URLs embedded in HTML (skip HTML pages).
    const directMatches =
      html.match(/https?:\/\/[^\s"'<>]+\.(?:m3u8|mp4)(?:\?[^\s"'<>]*)?/gi) || [];
    const seen = new Set<string>();
    const fallback: RankedStream[] = [];
    for (const raw of directMatches) {
      const cleaned = raw.replace(/&amp;/g, "&");
      if (!isMediaUrl(cleaned) || seen.has(cleaned)) continue;
      seen.add(cleaned);
      const isHls = /\.m3u8(?:[?#]|$)/i.test(cleaned);
      const height = parseQualityHeight(cleaned);
      const quality = height > 0 ? `${height}p` : "auto";
      fallback.push({
        stream: {
          server: isHls ? `Eporner HLS (${quality})` : `Eporner MP4 (${quality})`,
          link: cleaned,
          type: isHls ? "m3u8" : "mp4",
          quality,
          headers: STREAM_HEADERS,
          ...(thumbnails ? { thumbnails } : {}),
        },
        height,
        isAv1: /av1/i.test(cleaned),
        isHls,
      });
    }

    return sortStreams(fallback, isDownload);
  } catch (err) {
    throwProviderError("Eporner", "stream", err);
  }
}
