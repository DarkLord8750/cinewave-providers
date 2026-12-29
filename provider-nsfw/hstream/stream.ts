import {
  CXXX_UA,
  buildCxxxHeaders,
  cxxxPost,
  dedupeCxxxStreams,
  handleCxxxStreamError,
  inferStreamType,
  isCloudflareBlock,
  parseJsonSafe,
} from "../cxxxCommon";
import { DEFAULT_REQUEST_TIMEOUT_MS } from "../../providers/http";
import { ProviderContext, Stream } from "../../providers/types";

const BASE_URL = "https://hstream.moe";

function extractCookies(rawSetCookie: unknown): {
  cookieHeader: string;
  xsrfToken: string;
} {
  const list: string[] = Array.isArray(rawSetCookie)
    ? rawSetCookie.map(String)
    : typeof rawSetCookie === "string"
      ? rawSetCookie.split(/,(?=\s*[^=;,\s]+=)/)
      : [];

  const pairs: string[] = [];
  let xsrfToken = "";
  for (const entry of list) {
    const pair = entry.split(";")[0].trim();
    if (!pair || !pair.includes("=")) continue;
    pairs.push(pair);
    if (pair.startsWith("XSRF-TOKEN=")) {
      const rawVal = pair.slice("XSRF-TOKEN=".length);
      try {
        xsrfToken = decodeURIComponent(rawVal);
      } catch {
        xsrfToken = rawVal;
      }
    }
  }
  return { cookieHeader: pairs.join("; "), xsrfToken };
}

function getVideoUrlPath(isLegacy: boolean, resolution: string): string {
  if (isLegacy) {
    if (resolution === "720") return "/x264.720p.mp4";
    return `/av1.${resolution}.webm`;
  }
  return `/${resolution}/manifest.mpd`;
}

export async function getStream({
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
    const pageRes = await providerContext.axios.get(link, {
      headers: buildCxxxHeaders(link, { referer: `${BASE_URL}/`, signal }),
      timeout: DEFAULT_REQUEST_TIMEOUT_MS,
      signal,
      validateStatus: () => true,
    });
    const html = typeof pageRes?.data === "string" ? pageRes.data : "";
    if (isCloudflareBlock(pageRes?.status || 0, html)) {
      throw new Error("Cloudflare verification required for hstream.moe.");
    }
    if (!html) return [];

    const { cookieHeader, xsrfToken } = extractCookies(
      pageRes?.headers?.["set-cookie"],
    );
    const $ = providerContext.cheerio.load(html);
    const episodeId = $("input#e_id").first().attr("value")?.trim() || "";
    if (!episodeId) return [];

    const apiRes = await cxxxPost(
      providerContext,
      `${BASE_URL}/player/api`,
      JSON.stringify({ episode_id: episodeId }),
      {
        referer: link,
        cookie: cookieHeader || undefined,
        signal,
        headers: {
          "Content-Type": "application/json",
          Origin: BASE_URL,
          "X-Requested-With": "XMLHttpRequest",
          ...(xsrfToken ? { "X-XSRF-TOKEN": xsrfToken } : {}),
        },
      },
    );

    const payload = parseJsonSafe<{
      legacy?: number;
      resolution?: string;
      stream_url?: string;
      stream_domains?: string[];
    }>(apiRes.data ?? apiRes.text);

    if (!payload?.stream_url || !Array.isArray(payload.stream_domains)) {
      return [];
    }

    const domain = String(payload.stream_domains[0] || "").replace(/\/+$/, "");
    if (!domain) return [];
    const streamPath = String(payload.stream_url).replace(/^\/+/, "");
    const urlBase = `${domain}/${streamPath}`;
    const isLegacy = Number(payload.legacy || 0) !== 0;

    const resolutions = ["720", "1080"];
    if (String(payload.resolution || "").toLowerCase() === "4k") {
      resolutions.push("2160");
    }

    const streams: Stream[] = [];
    for (const res of resolutions) {
      const url = `${urlBase}${getVideoUrlPath(isLegacy, res)}`;
      const type = inferStreamType(url);
      streams.push({
        server: `HStream (${res}p${type === "dash" ? " DASH" : ""})`,
        link: url,
        type,
        quality: res,
        headers: {
          "User-Agent": CXXX_UA,
          Referer: `${BASE_URL}/`,
        },
      });
    }

    return dedupeCxxxStreams(streams);
  } catch (err) {
    handleCxxxStreamError("HStream", err);
  }
}
