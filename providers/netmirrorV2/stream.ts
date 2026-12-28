import { attachHlsDownloadOptions } from "../hlsDownloadOptions";
import {
  resolveEclipsiaPayload,
  runEclipsiaScrapers,
  type EclipsiaScraperEntry,
} from "../eclipsiaBridge";
import { throwProviderError } from "../providerErrors";
import { ProviderContext, Stream } from "../types";
import {
  NEWTV_PLAYER_UA,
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

const MASTER_FETCH_TIMEOUT_MS = 6000;
const VARIANT_PROBE_TIMEOUT_MS = 5000;

function extractOrigin(rawUrl: string | undefined): string {
  const candidate = String(rawUrl || "").trim();
  if (/^https?:\/\//i.test(candidate)) {
    try {
      return new URL(candidate).origin;
    } catch {
      // Fallback below.
    }
  }
  return NEWTV_REFERER;
}

function buildPlaybackHeaders(rawReferer: string | undefined): Record<string, string> {
  const origin = extractOrigin(rawReferer);
  return {
    Referer: `${origin}/`,
    Origin: origin,
    "User-Agent": NEWTV_PLAYER_UA,
  };
}

function isInvalidMasterPlaylist(body: string): boolean {
  const trimmed = body.trimStart();
  if (!trimmed.startsWith("#EXTM3U")) return true;
  if (!trimmed.includes("#EXT-X-STREAM-INF")) return true;
  if (trimmed.includes("/files/220884/")) return true;
  if (trimmed.includes("in=unknown")) return true;
  if (trimmed.includes("https:///files/")) return true;
  return false;
}

function isInvalidMediaPlaylist(body: string): boolean {
  const trimmed = body.trimStart();
  if (!trimmed.startsWith("#EXTM3U")) return true;
  if (/file has been removed|only valid users allowed/i.test(trimmed)) return true;
  return false;
}

function extractFirstVariantUrl(masterBody: string, masterUrl: string): string | null {
  const lines = masterBody.split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    try {
      const full = new URL(line, masterUrl).toString();
      if (/^https?:\/\//i.test(full)) return full;
    } catch {
      // Skip malformed line.
    }
  }
  return null;
}

async function validateAndNormalizeStreams(
  streams: Stream[],
  axios: ProviderContext["axios"],
  signal?: AbortSignal,
): Promise<Stream[]> {
  const preloaded = new Map<string, string>();
  const valid: Stream[] = [];

  for (const rawStream of streams) {
    const url = String(rawStream.link || "").trim();
    if (!/^https?:\/\//i.test(url) || !hasValidStreamToken(url)) continue;

    const rawReferer =
      rawStream.headers?.Referer || rawStream.headers?.referer || NEWTV_REFERER;
    const headers = buildPlaybackHeaders(rawReferer);
    const stream: Stream = { ...rawStream, link: url, headers };

    try {
      const masterRes = await axios.get(url, {
        headers,
        timeout: MASTER_FETCH_TIMEOUT_MS,
        responseType: "text",
        signal,
        validateStatus: () => true,
      });
      if (!masterRes || masterRes.status < 200 || masterRes.status >= 300) {
        continue;
      }
      const masterBody =
        typeof masterRes.data === "string"
          ? masterRes.data
          : String(masterRes.data || "");
      if (isInvalidMasterPlaylist(masterBody)) {
        continue;
      }

      const firstVariant = extractFirstVariantUrl(masterBody, url);
      if (firstVariant) {
        const variantRes = await axios.get(firstVariant, {
          headers,
          timeout: VARIANT_PROBE_TIMEOUT_MS,
          responseType: "text",
          signal,
          validateStatus: () => true,
        });
        if (!variantRes || variantRes.status < 200 || variantRes.status >= 300) {
          continue;
        }
        const variantBody =
          typeof variantRes.data === "string"
            ? variantRes.data
            : String(variantRes.data || "");
        if (isInvalidMediaPlaylist(variantBody)) {
          continue;
        }
      }

      preloaded.set(url, masterBody);
      valid.push(stream);
    } catch {
      // Skip streams that fail manifest or variant validation.
    }
  }

  return attachHlsDownloadOptions(valid, axios, signal, { preloaded });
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
      return validateAndNormalizeStreams(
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
    return validateAndNormalizeStreams(streams, providerContext.axios, signal);
  } catch (err) {
    throwProviderError("NetmirrorV2", "stream", err);
  }
};
