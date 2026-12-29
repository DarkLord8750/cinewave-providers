import {
  CXXX_UA,
  absUrl,
  cxxxGetHtml,
  dedupeCxxxStreams,
  handleCxxxStreamError,
  inferQuality,
  inferStreamType,
} from "../cxxxCommon";
import type { ProviderContext, Stream } from "../../providers/types";
import { BASE_URL } from "./posts";

const AD_HOSTS = [
  "fluidplayer.com",
  "doubleclick",
  "googlesyndication",
  "exoclick",
  "juicyads",
  "popads",
  "onclickads",
  "addtoany",
  "cloudflareinsights",
];

function isAdHost(url: string): boolean {
  const lower = url.toLowerCase();
  return AD_HOSTS.some((h) => lower.includes(h));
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
    const urls = new Set<string>();

    $("video source[src], video[src]").each((_: number, el: any) => {
      const node = $(el);
      const src = absUrl(node.attr("src") || node.attr("data-src"), link);
      if (src && !isAdHost(src)) urls.add(src);
    });

    const re = /https?:\/\/[^\s"'<>\\]+\.(?:mp4|m3u8|webm)[^\s"'<>\\]*/gi;
    let m: RegExpExecArray | null;
    while ((m = re.exec(html)) !== null) {
      const u = m[0].replace(/&amp;/g, "&");
      if (!isAdHost(u)) urls.add(u);
    }

    const streams: Stream[] = [];
    let idx = 0;
    for (const u of urls) {
      streams.push({
        server: idx === 0 ? "Youperv" : `Youperv (${idx + 1})`,
        link: u,
        type: inferStreamType(u),
        quality: inferQuality(u),
        headers: { "User-Agent": CXXX_UA, Referer: `${BASE_URL}/` },
      });
      idx++;
    }

    return dedupeCxxxStreams(streams);
  } catch (err) {
    handleCxxxStreamError("Youperv", err);
  }
};
