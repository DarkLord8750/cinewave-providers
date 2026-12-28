import { attachHlsDownloadOptions } from "../hlsDownloadOptions";
import {
  resolveEclipsiaPayload,
  runEclipsiaScrapers,
  type EclipsiaScraperEntry,
} from "../eclipsiaBridge";
import { throwProviderError } from "../providerErrors";
import { ProviderContext, Stream } from "../types";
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

function buildPlaybackHeaders(
  rawReferer: string | undefined,
): Record<string, string> {
  const origin = extractOrigin(rawReferer);
  return {
    Referer: `${origin}/`,
    Origin: origin,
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

async function normalizeAndFilterStreams(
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

    // Best-effort check: only reject confirmed fake/empty manifests (220884,
    // in=unknown, broken host, or empty #EXTM3U). Never drop streams on
    // sandbox/network/timeout errors so players still receive valid links.
    try {
      const masterRes = await axios.get(url, {
        headers,
        timeout: MASTER_FETCH_TIMEOUT_MS,
        responseType: "text",
        signal,
        validateStatus: () => true,
      });
      if (masterRes && masterRes.status >= 200 && masterRes.status < 300) {
        const masterBody =
          typeof masterRes.data === "string" ? masterRes.data : "";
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

    kept.push(stream);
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
      return normalizeAndFilterStreams(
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
    return normalizeAndFilterStreams(streams, providerContext.axios, signal);
  } catch (err) {
    throwProviderError("NetmirrorV2", "stream", err);
  }
};
