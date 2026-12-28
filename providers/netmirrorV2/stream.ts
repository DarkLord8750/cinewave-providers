import { attachHlsDownloadOptions } from "../hlsDownloadOptions";
import {
  resolveEclipsiaPayload,
  runEclipsiaScrapers,
  type EclipsiaScraperEntry,
} from "../eclipsiaBridge";
import { throwProviderError } from "../providerErrors";
import { ProviderContext, Stream, TextTracks } from "../types";
import {
  NEWTV_REFERER,
  OTT_LABELS,
  fetchNewTvJson,
  getNewTvToken,
  hasValidStreamToken,
  parseNewTvLink,
} from "./newtv";
import { run as runSoryn } from "./soryn";

const SCRAPERS: EclipsiaScraperEntry[] = [
  { id: "netmirrorV2", name: "NetmirrorV2", run: runSoryn },
];

const MASTER_FETCH_TIMEOUT_MS = 5000;

function extractOrigin(rawUrl: string | undefined): string {
  const candidate = String(rawUrl || "").trim();
  const match = /^(https?:\/\/[^/?#]+)/i.exec(candidate);
  return match ? match[1] : NEWTV_REFERER;
}

function sanitizePlaylistText(raw: unknown): string {
  if (typeof raw !== "string") return "";
  // Strip UTF-8 BOM and normalize line endings (aligned with CloudStream PlaylistSanitizer).
  return raw.replace(/^\uFEFF/, "").replace(/\r\n|\r/g, "\n");
}

function buildPlaybackHeaders(
  rawReferer: string | undefined,
): Record<string, string> {
  const origin = extractOrigin(rawReferer);
  const safeOrigin = origin.replace(/[\r\n\x00-\x1f\x7f]/g, "").trim();
  return {
    Referer: `${safeOrigin}/`,
    Origin: safeOrigin,
  };
}

function isConfirmedBadMaster(body: string): boolean {
  const trimmed = body.trimStart();
  if (!trimmed) return false;
  if (trimmed.includes("/files/220884/")) return true;
  if (trimmed.includes("in=unknown")) return true;
  if (trimmed.includes("https:///files/")) return true;
  if (trimmed.startsWith("#EXTM3U") && !trimmed.includes("#EXT-X-STREAM-INF")) {
    return true;
  }
  return false;
}

function parseHlsAttr(line: string, name: string): string {
  const match = new RegExp(`(?:[:,]|^)\\s*${name}=(?:"([^"]*)"|([^,]*))`).exec(
    line,
  );
  return String(match?.[1] ?? match?.[2] ?? "").trim();
}

function extractMasterSubtitles(masterBody: string): TextTracks | undefined {
  const subs: TextTracks = [];
  const seen = new Set<string>();
  const lines = masterBody.split(/\r?\n/);

  for (const raw of lines) {
    const line = raw.trim();
    if (!line.startsWith("#EXT-X-MEDIA:") || !line.includes("TYPE=SUBTITLES")) {
      continue;
    }
    const rawUri = parseHlsAttr(line, "URI");
    if (!rawUri || !/^https?:\/\//i.test(rawUri)) continue;
    // subscdn.top serves direct WEBVTT at the matching .vtt URL (works with no Referer).
    const uri = rawUri
      .replace(/\.m3u8(?=[?#]|$)/i, ".vtt")
      .replace(/\[/g, "%5B")
      .replace(/\]/g, "%5D");
    if (seen.has(uri)) continue;
    seen.add(uri);
    const title = parseHlsAttr(line, "NAME") || "Subtitle";
    const language = (parseHlsAttr(line, "LANGUAGE") || "en")
      .split(".")[0]
      .toLowerCase();
    subs.push({ title, language, type: "text/vtt", uri });
  }

  return subs.length > 0 ? subs : undefined;
}

function extractMuxedVariants(
  masterBody: string,
  baseStream: Stream,
  subtitles?: TextTracks,
): Stream[] {
  // Only expose direct single-hop variants when audio is muxed (no TYPE=AUDIO
  // line), so video-only tracks are never returned without audio.
  if (/TYPE=AUDIO/i.test(masterBody)) return [];

  const out: Stream[] = [];
  const lines = masterBody.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line.startsWith("#EXT-X-STREAM-INF:")) continue;
    const resolution = parseHlsAttr(line, "RESOLUTION");
    const heightMatch = /x(\d+)/i.exec(resolution);
    const quality = heightMatch ? heightMatch[1] : "auto";

    let nextUrl = "";
    for (let j = i + 1; j < lines.length; j++) {
      const candidate = lines[j].trim();
      if (!candidate) continue;
      if (candidate.startsWith("#")) break;
      nextUrl = candidate;
      break;
    }
    if (!/^https?:\/\//i.test(nextUrl) || !hasValidStreamToken(nextUrl)) continue;
    if (nextUrl.includes("/files/220884/") || nextUrl.includes("in=unknown")) {
      continue;
    }

    const label =
      quality !== "auto"
        ? `${baseStream.server} (${quality}p)`
        : baseStream.server;
    out.push({
      server: label,
      link: nextUrl,
      type: "m3u8",
      quality,
      headers: baseStream.headers,
      ...(subtitles ? { subtitles } : {}),
    });
  }

  out.sort(
    (a, b) => parseInt(b.quality || "0", 10) - parseInt(a.quality || "0", 10),
  );
  return out;
}

async function normalizeAndExpandStreams(
  streams: Stream[],
  axios: ProviderContext["axios"],
  signal?: AbortSignal,
): Promise<Stream[]> {
  const preloaded = new Map<string, string>();
  const kept: Stream[] = [];

  for (const rawStream of streams) {
    const url = String(rawStream.link || "").trim();
    if (!/^https?:\/\//i.test(url) || !hasValidStreamToken(url)) continue;

    const rawReferer =
      rawStream.headers?.Referer || rawStream.headers?.referer || NEWTV_REFERER;
    const headers = buildPlaybackHeaders(rawReferer);
    const stream: Stream = { ...rawStream, link: url, headers };

    let masterBody = "";
    try {
      const masterRes = await axios.get(url, {
        headers,
        timeout: MASTER_FETCH_TIMEOUT_MS,
        responseType: "text",
        signal,
        validateStatus: () => true,
      });
      if (masterRes && masterRes.status >= 200 && masterRes.status < 300) {
        masterBody = sanitizePlaylistText(masterRes.data);
        if (masterBody && isConfirmedBadMaster(masterBody)) {
          continue;
        }
        if (masterBody.trimStart().startsWith("#EXTM3U")) {
          preloaded.set(url, masterBody);
        }
      }
    } catch {
      // Keep the stream if the best-effort manifest check fails.
    }

    const subtitles =
      stream.subtitles ||
      (masterBody ? extractMasterSubtitles(masterBody) : undefined);
    if (subtitles && !stream.subtitles) {
      stream.subtitles = subtitles;
    }

    // For muxed-audio titles (e.g. Drishyam), place direct single-hop variant
    // playlists first so ExoPlayer sends Referer directly to the CDN host.
    const muxedVariants = masterBody
      ? extractMuxedVariants(masterBody, stream, subtitles)
      : [];
    if (muxedVariants.length > 0) {
      kept.push(...muxedVariants, stream);
    } else {
      kept.push(stream);
    }
  }

  return attachHlsDownloadOptions(kept, axios, signal, { preloaded });
}

export const getStream = async function ({
  link,
  type,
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
    const parsed = parseNewTvLink(link);
    if (parsed) {
      let player: any = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        if (attempt === 1) {
          await getNewTvToken(providerContext, signal, true);
        }
        player = await fetchNewTvJson(
          "player.php",
          parsed.ott,
          { id: parsed.id },
          providerContext,
          signal,
        );
        const candidateUrl = String(player?.video_link || "").trim();
        if (
          player &&
          player.status !== "otp" &&
          /^https?:\/\//i.test(candidateUrl) &&
          hasValidStreamToken(candidateUrl)
        ) {
          break;
        }
        player = null;
      }
      if (!player) return [];

      const videoLink = String(player.video_link || "").trim();
      const headers = buildPlaybackHeaders(player.referer);
      const candidate: Stream = {
        server: `NetMirror • ${OTT_LABELS[parsed.ott]}`,
        link: videoLink,
        type: "m3u8",
        quality: "auto",
        headers,
      };
      return normalizeAndExpandStreams(
        [candidate],
        providerContext.axios,
        signal,
      );
    }

    const payload = await resolveEclipsiaPayload(link, type, providerContext);
    if (!payload) return [];

    const streams = await runEclipsiaScrapers(
      SCRAPERS,
      payload,
      providerContext,
      signal,
      { concurrency: 1, perScraperTimeoutMs: 20000, isDownload },
    );
    return normalizeAndExpandStreams(streams, providerContext.axios, signal);
  } catch (err) {
    throwProviderError("NetmirrorV2", "stream", err);
  }
};
