import {
  CXXX_UA,
  absUrl,
  cxxxGetHtml,
  cxxxPost,
  dedupeCxxxStreams,
  getOrigin,
  handleCxxxStreamError,
  inferQuality,
  parseJsonSafe,
} from "../cxxxCommon";
import { resolveCxxxEmbeds } from "../extractors/cxxxEmbeds";
import type { ProviderContext, Stream } from "../../providers/types";
import { BASE_URL } from "./catalog";

async function extractVidhost(
  embedUrl: string,
  providerContext: ProviderContext,
  signal?: AbortSignal,
): Promise<Stream[]> {
  try {
    const origin = getOrigin(embedUrl);
    if (!origin) return [];
    const filecode = embedUrl.replace(/\/+$/, "").split("/").pop()?.split(/[?#]/)[0] || "";
    if (!filecode) return [];
    const res = await cxxxPost(
      providerContext,
      `${origin}/api/stream`,
      { filecode, device: "web", codecs: [] },
      {
        referer: embedUrl,
        headers: {
          "Content-Type": "application/json",
          Origin: origin,
        },
        signal,
      },
    );
    const json = parseJsonSafe<any>(res.data ?? res.text);
    const streamUrl = String(json?.streaming_url || "").trim();
    if (!/^https?:\/\//i.test(streamUrl)) return [];
    return [
      {
        server: "Vidhost",
        link: streamUrl,
        type: "m3u8",
        quality: inferQuality(streamUrl),
        headers: {
          "User-Agent": CXXX_UA,
          Referer: embedUrl,
          Origin: origin,
        },
      },
    ];
  } catch {
    return [];
  }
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
  isDownload?: boolean;
}): Promise<Stream[]> {
  try {
    if (!link) return [];
    const targets: string[] = [];

    if (/^https?:\/\//i.test(link) && link.startsWith(BASE_URL)) {
      const html = await cxxxGetHtml(providerContext, link, { referer: `${BASE_URL}/`, signal });
      const $ = providerContext.cheerio.load(html);
      $("iframe[data-litespeed-src], iframe[src]").each((_: number, el: any) => {
        const src = absUrl($(el).attr("data-litespeed-src") || $(el).attr("src"), link);
        if (src) targets.push(src);
      });
    } else {
      targets.push(link);
    }

    const out: Stream[] = [];
    const fallbackEmbeds: string[] = [];
    for (const target of Array.from(new Set(targets))) {
      if (/vidhost/i.test(target)) {
        const s = await extractVidhost(target, providerContext, signal);
        if (s.length > 0) {
          out.push(...s);
          continue;
        }
      }
      fallbackEmbeds.push(target);
    }

    if (fallbackEmbeds.length > 0) {
      const resolved = await resolveCxxxEmbeds(
        fallbackEmbeds,
        providerContext,
        link,
        signal,
        "Aagmaal",
      );
      out.push(...resolved);
    }

    return dedupeCxxxStreams(out);
  } catch (err) {
    handleCxxxStreamError("Aagmaal", err);
  }
};
