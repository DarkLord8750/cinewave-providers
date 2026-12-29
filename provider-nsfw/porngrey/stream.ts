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

const BASE_URL = "https://www.porngrey.net";
const PROVIDER_NAME = "Porngrey";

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
    const streams: Stream[] = [];
    const seen = new Set<string>();

    const videoUrlRe = /(?:video_url|video_alt_url\d*):\s*'([^']+)'/g;
    let m: RegExpExecArray | null;
    while ((m = videoUrlRe.exec(html)) !== null) {
      const cleanUrl = absUrl(m[1], BASE_URL);
      if (!cleanUrl || seen.has(cleanUrl)) continue;
      seen.add(cleanUrl);
      const qm = /-(\d+)p?\.mp4/i.exec(cleanUrl);
      const quality = qm ? qm[1] : inferQuality(cleanUrl);
      streams.push({
        server: quality !== "auto" ? `${PROVIDER_NAME} (${quality}p)` : PROVIDER_NAME,
        link: cleanUrl,
        type: inferStreamType(cleanUrl),
        quality,
        headers: { Referer: `${BASE_URL}/`, "User-Agent": CXXX_UA },
      });
    }

    const iframes: string[] = [];
    $("iframe[src]").each((_: number, el: any) => {
      const src = absUrl($(el).attr("src"), link);
      if (src && !src.includes("porngrey.net")) iframes.push(src);
    });
    if (iframes.length > 0) {
      const resolved = await resolveCxxxEmbeds(iframes, providerContext, `${BASE_URL}/`, signal);
      streams.push(...resolved);
    }

    return dedupeCxxxStreams(streams);
  } catch (err) {
    throwProviderError(PROVIDER_NAME, "getStream", err);
  }
};
