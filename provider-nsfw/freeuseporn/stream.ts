import {
  CXXX_UA,
  cxxxGet,
  cxxxGetHtml,
  dedupeCxxxStreams,
  handleCxxxStreamError,
} from "../cxxxCommon";
import { ProviderContext, Stream } from "../../providers/types";

const BASE_URL = "https://www.freeuseporn.com";
const PROBE_HEIGHTS = [2160, 1080, 720, 480, 360, 240];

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
    const id = /\/video\/(\d+)/.exec(link)?.[1];
    if (!id) return [];

    const html = await cxxxGetHtml(providerContext, link, {
      referer: `${BASE_URL}/`,
      signal,
    });

    const found = new Map<number, string>();
    const re = new RegExp(
      `(?:https?:)?\\/{0,2}(?:[a-z0-9.-]+)?\\/media\\/videos\\/h264\\/${id}_(\\d{3,4})p\\.mp4`,
      "gi",
    );
    let m: RegExpExecArray | null;
    while ((m = re.exec(html)) !== null) {
      const h = parseInt(m[1], 10);
      if (h && !found.has(h)) {
        found.set(h, `${BASE_URL}/media/videos/h264/${id}_${h}p.mp4`);
      }
    }

    if (found.size === 0) {
      await Promise.all(
        PROBE_HEIGHTS.map(async (h) => {
          const candidate = `${BASE_URL}/media/videos/h264/${id}_${h}p.mp4`;
          try {
            const res = await cxxxGet(providerContext, candidate, {
              referer: `${BASE_URL}/`,
              signal,
              headers: { Range: "bytes=0-1" },
            });
            if (res.status >= 200 && res.status < 300) {
              found.set(h, candidate);
            }
          } catch {
            // Skip unavailable rendition.
          }
        }),
      );
    }

    const streams: Stream[] = Array.from(found.entries())
      .sort((a, b) => b[0] - a[0])
      .map(([h, url]) => ({
        server: `Freeuseporn (${h}p)`,
        link: url,
        type: "mp4",
        quality: String(h),
        headers: {
          "User-Agent": CXXX_UA,
          Referer: `${BASE_URL}/`,
        },
      }));

    return dedupeCxxxStreams(streams);
  } catch (err) {
    handleCxxxStreamError("Freeuseporn", err);
  }
}
