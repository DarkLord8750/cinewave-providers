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
import { BASE_URL } from "./posts";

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
    const streams: Stream[] = [];
    const seen = new Set<string>();

    const re = /(video_url|video_alt_url\d*)\s*:\s*'([^']+)'/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(html)) !== null) {
      const key = m[1];
      let url = m[2].trim();
      if (!url || url.startsWith("function/")) continue;
      url = absUrl(url, BASE_URL);
      if (!url || seen.has(url)) continue;
      seen.add(url);
      const labelMatch = new RegExp(`${key}_text\\s*:\\s*'([^']*)'`).exec(html);
      const label = labelMatch?.[1]?.trim() || "";
      const q = inferQuality(`${label} ${url}`);
      streams.push({
        server: label ? `Whoreshub ${label}` : "Whoreshub",
        link: url,
        type: inferStreamType(url),
        quality: q,
        headers: {
          "User-Agent": CXXX_UA,
          Referer: link,
          Origin: BASE_URL,
        },
      });
    }

    if (streams.length > 0) {
      return dedupeCxxxStreams(streams);
    }

    const $ = providerContext.cheerio.load(html);
    const iframeUrls: string[] = [];
    $(
      "div.player iframe[src], div.video-holder iframe[src], .embed-wrap iframe[src]",
    ).each((_: number, el: any) => {
      const src = absUrl($(el).attr("src"), link);
      if (src) iframeUrls.push(src);
    });

    return await resolveCxxxEmbeds(
      iframeUrls,
      providerContext,
      link,
      signal,
      "Whoreshub",
    );
  } catch (err) {
    handleCxxxStreamError("Whoreshub", err);
  }
};
