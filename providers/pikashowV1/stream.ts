import { DEFAULT_REQUEST_TIMEOUT_MS } from "../http";
import { throwProviderError } from "../providerErrors";
import { ProviderContext, Stream } from "../types";
import { PIKASHOW_BASES } from "./posts";

function parseHeaderStr(raw: string, uaStr?: string): Record<string, string> {
  const headers: Record<string, string> = {};
  if (raw && typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        for (const [k, v] of Object.entries(parsed)) {
          if (v !== undefined && v !== null) headers[k] = String(v);
        }
      }
    } catch {
      // Ignore invalid JSON headerStr.
    }
  }
  if (uaStr && !headers["User-Agent"] && !headers["user-agent"]) {
    headers["User-Agent"] = uaStr;
  }
  return headers;
}

export const getStream = async function ({
  link,
  signal,
  providerContext,
}: {
  link: string;
  type?: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Stream[]> {
  try {
    let payload: any = {};
    try {
      payload = JSON.parse(String(link || "{}"));
    } catch {
      payload = { id: String(link || "") };
    }

    let videoUrl = String(payload.videoUrl || "").trim();
    let headerStr = String(payload.headerStr || "");
    let uaStr = String(payload.uaStr || "");

    if (!/^https?:\/\//i.test(videoUrl) && payload.id) {
      for (const base of PIKASHOW_BASES) {
        try {
          const res = await providerContext.axios.get(
            `${base}/v1/api/video?id=${encodeURIComponent(String(payload.id))}`,
            {
              headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json" },
              timeout: DEFAULT_REQUEST_TIMEOUT_MS,
              signal,
              validateStatus: () => true,
            },
          );
          if (!res || res.status < 200 || res.status >= 300) continue;
          const body = typeof res.data === "string" ? JSON.parse(res.data) : res.data;
          const d = body?.data ?? body;
          if (d?.videoUrl || d?.playUrl || d?.url) {
            videoUrl = String(d.videoUrl || d.playUrl || d.url).trim();
            headerStr = headerStr || String(d.headerStr || "");
            uaStr = uaStr || String(d.uaStr || d.uastr || "");
            break;
          }
        } catch {
          // Try next mirror.
        }
      }
    }

    if (!/^https?:\/\//i.test(videoUrl)) return [];
    const lower = videoUrl.split(/[?#]/)[0].toLowerCase();
    const type = lower.endsWith(".m3u8")
      ? "m3u8"
      : lower.endsWith(".mpd")
        ? "dash"
        : lower.endsWith(".mkv")
          ? "mkv"
          : "mp4";
    return [
      {
        server: "Pikashow V1",
        link: videoUrl,
        type,
        quality: "auto",
        headers: parseHeaderStr(headerStr, uaStr),
      },
    ];
  } catch (err) {
    throwProviderError("Pikashow V1", "stream", err);
  }
};
