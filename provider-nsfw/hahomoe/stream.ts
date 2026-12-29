import {
  CXXX_UA,
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxStreams,
  extractDirectMediaFromText,
  handleCxxxStreamError,
  inferQuality,
  inferStreamType,
} from "../cxxxCommon";
import { ProviderContext, Stream } from "../../providers/types";

const BASE_URL = "https://haho.moe";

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
    const html = await cxxxGetHtml(providerContext, link, {
      referer: `${BASE_URL}/`,
      signal,
    });
    const $ = providerContext.cheerio.load(html);
    const streams: Stream[] = [];

    const mirrorUrls: { release: string; embedUrl: string }[] = [];
    $('[aria-labelledby="mirror-dropdown"] > li > a.dropdown-item').each(
      (_: number, elem: any) => {
        const el = $(elem);
        const release = cleanText(el.text()).replace(/\//g, "").trim() || "Mirror";
        const href = String(el.attr("href") || "");
        const m = /[?&]v=([^&#]+)/.exec(href);
        if (m?.[1]) {
          mirrorUrls.push({
            release,
            embedUrl: `${BASE_URL}/embed?v=${m[1]}`,
          });
        }
      },
    );

    for (const mirror of mirrorUrls) {
      try {
        const embedHtml = await cxxxGetHtml(providerContext, mirror.embedUrl, {
          referer: link,
          signal,
        });
        const $e = providerContext.cheerio.load(embedHtml);
        $e("video#player > source, video source").each(
          (_: number, sElem: any) => {
            const s = $e(sElem);
            const src = absUrl(s.attr("src"), BASE_URL);
            if (!src) return;
            const qLabel = cleanText(s.attr("title") || s.attr("label") || "");
            const quality = inferQuality(qLabel || src);
            streams.push({
              server: `Haho.moe ${mirror.release}${qLabel ? ` - ${qLabel}` : ""}`,
              link: src,
              type: inferStreamType(src),
              quality,
              headers: {
                "User-Agent": CXXX_UA,
                Referer: `${BASE_URL}/`,
              },
            });
          },
        );
      } catch {
        // Ignore single failing mirror.
      }
    }

    if (streams.length === 0) {
      return extractDirectMediaFromText(html, link, "Haho.moe", `${BASE_URL}/`);
    }

    return dedupeCxxxStreams(streams);
  } catch (err) {
    handleCxxxStreamError("Haho.moe", err);
  }
}
