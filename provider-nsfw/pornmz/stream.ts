import {
  CXXX_UA,
  absUrl,
  cxxxGetHtml,
  dedupeCxxxStreams,
  inferQuality,
  inferStreamType,
} from "../cxxxCommon";
import { resolveCxxxEmbeds } from "../extractors/cxxxEmbeds";
import { throwProviderError } from "../../providers/providerErrors";
import { ProviderType, Stream } from "../../providers/types";

const BASE_URL = "https://pornmz.com";
const PROVIDER_NAME = "Pornmz";

export const getStream = async function ({
  link,
  signal,
  providerContext,
}: Parameters<ProviderType["GetStream"]>[0]): Promise<Stream[]> {
  try {
    const html = await cxxxGetHtml(providerContext, link, {
      referer: `${BASE_URL}/`,
      signal,
    });
    const $ = providerContext.cheerio.load(html);
    const found: string[] = [];
    const seen = new Set<string>();
    const addFound = (raw: string) => {
      const full = absUrl(raw, link);
      if (full && /\.(?:m3u8|mp4)/i.test(full) && !seen.has(full)) {
        seen.add(full);
        found.push(full);
      }
    };

    $('meta[itemprop="contentUrl"]').each((_: number, el: any) => {
      const content = ($(el).attr("content") || "").trim();
      if (/^https?:\/\//i.test(content)) addFound(content);
    });

    const externalEmbeds: string[] = [];
    const internalFrames: string[] = [];
    $("iframe[src], iframe[data-src]").each((_: number, el: any) => {
      const src = absUrl($(el).attr("src") || $(el).attr("data-src"), link);
      if (!src) return;
      const lower = src.toLowerCase();
      if (lower.includes("pornmz") || lower.includes("player-x.php")) {
        internalFrames.push(src);
      } else {
        externalEmbeds.push(src);
      }
    });

    await Promise.all(
      internalFrames.slice(0, 4).map(async (frameUrl) => {
        try {
          const pHtml = await cxxxGetHtml(providerContext, frameUrl, {
            referer: link,
            signal,
          });
          const $p = providerContext.cheerio.load(pHtml);
          $p("video source[src], video[src]").each((_: number, el: any) => {
            addFound($(el).attr("src") || "");
          });
        } catch {
          // Ignore broken internal iframe.
        }
      }),
    );

    $("video source[src]").each((_: number, el: any) => {
      addFound($(el).attr("src") || "");
    });

    const re = /(?:video_url|file)\s*[:=]\s*['"](https?:\/\/[^'"\s]+\.(?:mp4|m3u8)[^'"\s]*)['"]/gi;
    let m: RegExpExecArray | null;
    while ((m = re.exec(html)) !== null) {
      addFound(m[1]);
    }

    const streams: Stream[] = found.map((mediaUrl) => {
      const isTwimg = mediaUrl.toLowerCase().includes("twimg.com");
      return {
        server: PROVIDER_NAME,
        link: mediaUrl,
        type: inferStreamType(mediaUrl),
        quality: inferQuality(mediaUrl),
        headers: isTwimg
          ? { "User-Agent": CXXX_UA }
          : { Referer: `${BASE_URL}/`, "User-Agent": CXXX_UA },
      };
    });

    if (externalEmbeds.length > 0) {
      const resolved = await resolveCxxxEmbeds(externalEmbeds, providerContext, link, signal);
      streams.push(...resolved);
    }

    return dedupeCxxxStreams(streams);
  } catch (err) {
    throwProviderError(PROVIDER_NAME, "getStream", err);
  }
};
