import {
  CXXX_UA,
  absUrl,
  cxxxGet,
  cxxxGetHtml,
  dedupeCxxxStreams,
  handleCxxxStreamError,
  inferQuality,
  inferStreamType,
} from "../cxxxCommon";
import { resolveCxxxEmbed } from "../extractors/cxxxEmbeds";
import type { ProviderContext, Stream } from "../../providers/types";
import { BASE_URL } from "./posts";

async function resolveVidXtapes(
  url: string,
  providerContext: ProviderContext,
  referer: string,
  signal?: AbortSignal,
): Promise<Stream[]> {
  try {
    const res = await cxxxGet(providerContext, url, { referer, signal });
    const srcMatch = /src:\s*'([^']+)'/.exec(res.text || "");
    const resolved = absUrl(srcMatch?.[1] || "", res.url || url);
    if (!resolved) return [];
    return [
      {
        server: "VID Xtapes",
        link: resolved,
        type: inferStreamType(resolved),
        quality: inferQuality(resolved),
        headers: { "User-Agent": CXXX_UA, Referer: referer },
      },
    ];
  } catch {
    return [];
  }
}

export const getStream = async ({
  link,
  signal,
  providerContext,
}: {
  link: string;
  type?: string;
  signal?: AbortSignal;
  isDownload?: boolean;
  providerContext: ProviderContext;
}): Promise<Stream[]> => {
  try {
    const html = await cxxxGetHtml(providerContext, link, {
      referer: `${BASE_URL}/`,
      signal,
    });
    const $ = providerContext.cheerio.load(html);
    const urls: string[] = [];
    $("#video-code iframe").each((_: number, el: any) => {
      const src = absUrl($(el).attr("src"), link);
      if (src) urls.push(src);
    });

    const nested = await Promise.all(
      Array.from(new Set(urls))
        .slice(0, 8)
        .map(async (u) => {
          if (u.includes("vid.xtapes.to")) {
            const vid = await resolveVidXtapes(u, providerContext, link, signal);
            if (vid.length > 0) return vid;
          }
          return resolveCxxxEmbed(u, providerContext, link, signal, "Xtapes");
        }),
    );
    return dedupeCxxxStreams(nested.flat());
  } catch (err) {
    handleCxxxStreamError("Xtapes", err);
  }
};
