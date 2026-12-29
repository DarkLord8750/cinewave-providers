import {
  CXXX_UA,
  absUrl,
  cxxxGetHtml,
  dedupeCxxxStreams,
  extractDirectMediaFromText,
  inferQuality,
  inferStreamType,
} from "../cxxxCommon";
import { resolveCxxxEmbeds } from "../extractors/cxxxEmbeds";
import { throwProviderError } from "../../providers/providerErrors";
import { ProviderType, Stream } from "../../providers/types";

const BASE_URL = "https://incestflix.com.co";
const PROVIDER_NAME = "IncestFlix";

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

    $("video source[src], video[src]").each((_: number, el: any) => {
      const src = absUrl($(el).attr("src"), link);
      if (!src) return;
      streams.push({
        server: PROVIDER_NAME,
        link: src,
        type: inferStreamType(src),
        quality: inferQuality(src),
        headers: { Referer: `${BASE_URL}/`, "User-Agent": CXXX_UA },
      });
    });

    if (streams.length > 0) return dedupeCxxxStreams(streams);

    const direct = extractDirectMediaFromText(html, link, PROVIDER_NAME, `${BASE_URL}/`);
    if (direct.length > 0) return direct;

    const iframes: string[] = [];
    $("iframe[src]").each((_: number, el: any) => {
      const src = absUrl($(el).attr("src"), link);
      if (src) iframes.push(src);
    });
    if (iframes.length > 0) {
      return await resolveCxxxEmbeds(iframes, providerContext, link, signal);
    }
    return [];
  } catch (err) {
    throwProviderError(PROVIDER_NAME, "getStream", err);
  }
};
