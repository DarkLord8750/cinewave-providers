import {
  CXXX_UA,
  absUrl,
  cxxxGetHtml,
  dedupeCxxxStreams,
  handleCxxxStreamError,
  inferQuality,
  inferStreamType,
} from "../cxxxCommon";
import { resolveCxxxEmbeds } from "../extractors/cxxxEmbeds";
import type { ProviderContext, Stream } from "../../providers/types";
import { BASE_URL } from "./catalog";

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
    const html = await cxxxGetHtml(providerContext, link, { referer: `${BASE_URL}/`, signal });
    const $ = providerContext.cheerio.load(html);
    const directStreams: Stream[] = [];
    const externalEmbeds: string[] = [];

    const candidates: string[] = [];
    $("iframe[src]").each((_: number, el: any) => {
      const s = absUrl($(el).attr("src"), link);
      if (s) candidates.push(s);
    });
    $("video source[src]").each((_: number, el: any) => {
      const s = absUrl($(el).attr("src"), link);
      if (s) candidates.push(s);
    });
    $("[src*='cdn.mmsvibex.fit']").each((_: number, el: any) => {
      const s = absUrl($(el).attr("src"), link);
      if (s) candidates.push(s);
    });

    for (const c of Array.from(new Set(candidates))) {
      if (/mmsvibex\.fit/i.test(c) && !/\.html?(?:[?#]|$)/i.test(c)) {
        directStreams.push({
          server: "Mmsvibex",
          link: c,
          type: inferStreamType(c),
          quality: inferQuality(c),
          headers: {
            "User-Agent": CXXX_UA,
            Referer: `${BASE_URL}/`,
          },
        });
      } else {
        externalEmbeds.push(c);
      }
    }

    if (externalEmbeds.length > 0) {
      const resolved = await resolveCxxxEmbeds(
        externalEmbeds,
        providerContext,
        `${BASE_URL}/`,
        signal,
        "Mmsvibex",
      );
      directStreams.push(...resolved);
    }

    return dedupeCxxxStreams(directStreams);
  } catch (err) {
    handleCxxxStreamError("Mmsvibex", err);
  }
};
