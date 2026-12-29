import { DEFAULT_REQUEST_TIMEOUT_MS } from "../http";
import { throwProviderError } from "../providerErrors";
import { ProviderContext, Stream, StreamDrm } from "../types";
import { SXCCE_SL_BASE } from "./api";

function parsePlayTarget(raw: string): { isJio: boolean; id: string } {
  const s = String(raw || "").trim();
  if (s.startsWith("slv1|play-jio|")) {
    return { isJio: true, id: s.slice(14).trim() };
  }
  if (s.startsWith("slv1|play|")) {
    return { isJio: false, id: s.slice(10).trim() };
  }
  return { isJio: false, id: s };
}

function parseClearKeys(entry: any): Record<string, string> | null {
  if (!entry || typeof entry !== "object") return null;
  if (
    typeof entry.kidHex === "string" &&
    typeof entry.keyHex === "string" &&
    /^[0-9a-f]{32}$/i.test(entry.kidHex) &&
    /^[0-9a-f]{32}$/i.test(entry.keyHex)
  ) {
    return { [entry.kidHex.toLowerCase()]: entry.keyHex.toLowerCase() };
  }
  if (
    typeof entry.clearkey === "string" &&
    /^[0-9a-f]{32}:[0-9a-f]{32}$/i.test(entry.clearkey.trim())
  ) {
    const [k, v] = entry.clearkey.trim().split(":");
    return { [k.toLowerCase()]: v.toLowerCase() };
  }
  if (entry.clearkey && typeof entry.clearkey === "object") {
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(entry.clearkey)) {
      if (
        typeof v === "string" &&
        /^[0-9a-f]{32}$/i.test(k) &&
        /^[0-9a-f]{32}$/i.test(v)
      ) {
        out[k.toLowerCase()] = v.toLowerCase();
      }
    }
    return Object.keys(out).length > 0 ? out : null;
  }
  return null;
}

export const getStream = async function ({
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
    const { isJio, id } = parsePlayTarget(link);
    if (!id) return [];

    const endpoints = isJio
      ? [`${SXCCE_SL_BASE}jio/${encodeURIComponent(id)}`]
      : [
          `${SXCCE_SL_BASE}${encodeURIComponent(id)}`,
          `${SXCCE_SL_BASE}jiosony/${encodeURIComponent(id)}`,
        ];

    const streams: Stream[] = [];
    for (const url of endpoints) {
      try {
        const res = await providerContext.axios.get(url, {
          headers: {
            "User-Agent": "Mozilla/5.0",
            Accept: "application/json",
            Origin: "https://www.sonyliv.com",
            Referer: "https://www.sonyliv.com/",
          },
          timeout: DEFAULT_REQUEST_TIMEOUT_MS,
          signal,
          validateStatus: () => true,
        });
        if (!res || res.status < 200 || res.status >= 300) continue;
        const data =
          typeof res.data === "string"
            ? (() => {
                try {
                  return JSON.parse(res.data);
                } catch {
                  return null;
                }
              })()
            : res.data;
        if (!data || typeof data !== "object") continue;

        const candidates = Array.isArray(data)
          ? data
          : Array.isArray(data.sources)
            ? data.sources
            : [data];

        for (const src of candidates) {
          const mediaUrl = String(
            src?.mpd || src?.m3u8 || src?.url || src?.playUrl || "",
          ).trim();
          if (!/^https?:\/\//i.test(mediaUrl)) continue;
          const isDash =
            Boolean(src?.mpd) || mediaUrl.split(/[?#]/)[0].endsWith(".mpd");
          const clearKeys = parseClearKeys(src);
          const laUrl =
            typeof src?.laURL === "string" && /^https?:\/\//i.test(src.laURL)
              ? src.laURL.trim()
              : "";
          let drm: StreamDrm | undefined;
          if (clearKeys) {
            drm = { type: "clearkey", clearKeys };
          } else if (laUrl) {
            drm = { type: "widevine", licenseServer: laUrl };
          }
          if (isDownload && drm) continue;

          const headers: Record<string, string> = {
            "User-Agent":
              typeof src?.headers?.["User-Agent"] === "string"
                ? src.headers["User-Agent"]
                : "Mozilla/5.0",
            Referer:
              typeof src?.referer === "string"
                ? src.referer
                : isJio
                  ? "https://www.jiotv.com/"
                  : "https://www.sonyliv.com/",
            Origin:
              typeof src?.origin === "string"
                ? src.origin
                : isJio
                  ? "https://www.jiotv.com"
                  : "https://www.sonyliv.com",
          };

          streams.push({
            server: isJio ? "SonyLIV • JioTV" : "SonyLIV V1",
            link: mediaUrl,
            type: isDash ? "dash" : "m3u8",
            quality: "auto",
            headers,
            ...(drm ? { drm } : {}),
          });
        }
        if (streams.length > 0) break;
      } catch {
        // Try next endpoint.
      }
    }

    return streams;
  } catch (err) {
    throwProviderError("SonyLIV V1", "stream", err);
  }
};
