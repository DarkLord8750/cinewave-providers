import {
  CXXX_UA,
  absUrl,
  cxxxGetHtml,
  cxxxPost,
  dedupeCxxxStreams,
  inferQuality,
  inferStreamType,
  parseJsonSafe,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { ProviderContext, Stream } from "../../providers/types";

const BASE = "https://spankbang.com";
const COOKIE =
  "age_pass=1; cookie_consent_required=0; show_cookie_consent_modal=0; av=simple:True:True; backend_version=main; media_layout=four-col; coc=IN; country=US";
const PROVIDER = "SpankBang";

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
    const html = await cxxxGetHtml(providerContext, link, {
      referer: `${BASE}/`,
      cookie: COOKIE,
      signal,
    });
    const $ = providerContext.cheerio.load(html);
    const headers: Record<string, string> = { Referer: link, "User-Agent": CXXX_UA };
    const streams: Stream[] = [];

    const push = (rawUrl: string, qHint: string, typeHint?: string) => {
      const clean = absUrl(rawUrl.replace(/\\\//g, "/"), link);
      if (!/^https?:\/\//i.test(clean)) return;
      if (/preview|sprite|thumb/i.test(clean)) return;
      const quality = inferQuality(`${qHint} ${clean}`);
      const type = inferStreamType(clean, typeHint);
      streams.push({
        server: quality !== "auto" ? `${PROVIDER} (${quality}p)` : PROVIDER,
        link: clean,
        type,
        quality,
        headers,
      });
    };

    // 1. stream_url_<quality> JS variables
    const varRe = /stream_url_([a-zA-Z0-9_-]+)\s*=\s*['"]([^'"]+)['"]/gi;
    let m: RegExpExecArray | null;
    while ((m = varRe.exec(html)) !== null) {
      push(m[2], m[1], /m3u8/i.test(m[1]) ? "m3u8" : undefined);
    }

    // 2. HTML <video><source> tags
    $("div#video_container video > source, video > source").each((_: number, elem: any) => {
      const el = $(elem);
      const src = el.attr("src") || "";
      const q = el.attr("label") || el.attr("data-quality") || "";
      if (src) push(src, q);
    });

    // 3. stream_data quality map
    const mapRe = /['"](4k|2160p|1080p|720p|480p|320p|240p)['"]\s*:\s*\[?\s*['"](https?:\/\/[^'"]+)['"]/gi;
    while ((m = mapRe.exec(html)) !== null) {
      push(m[2], m[1]);
    }

    // 4. Direct .m3u8 URLs in HTML
    const m3u8Re = /https?:\/\/[^"'\s\\]+\.m3u8[^"'\s\\]*/gi;
    while ((m = m3u8Re.exec(html.replace(/\\\//g, "/"))) !== null) {
      push(m[0], "auto", "m3u8");
    }

    // 5. Fallback /api/videos/stream endpoint using data-streamkey
    if (streams.length === 0) {
      const keyMatch = /data-streamkey\s*=\s*['"]([^'"]+)['"]/i.exec(html);
      const streamKey =
        keyMatch?.[1] || $("[data-streamkey]").first().attr("data-streamkey") || "";
      if (streamKey) {
        try {
          const res = await cxxxPost(
            providerContext,
            `${BASE}/api/videos/stream`,
            `id=${encodeURIComponent(streamKey)}&data=0`,
            {
              referer: link,
              cookie: COOKIE,
              headers: {
                "Content-Type": "application/x-www-form-urlencoded",
                "X-Requested-With": "XMLHttpRequest",
                Accept: "application/json, text/javascript, */*; q=0.01",
              },
              signal,
            },
          );
          const json = parseJsonSafe<Record<string, unknown>>(res.data ?? res.text);
          if (json) {
            for (const [key, val] of Object.entries(json)) {
              if (Array.isArray(val)) {
                for (const item of val) {
                  if (typeof item === "string" && item.trim()) push(item, key);
                }
              } else if (typeof val === "string" && val.trim()) {
                push(val, key);
              }
            }
          }
        } catch {
          // Return empty if fallback API fails.
        }
      }
    }

    return dedupeCxxxStreams(streams);
  } catch (err) {
    throwProviderError(PROVIDER, "getStream", err);
  }
};
