import {
  CXXX_UA,
  absUrl,
  cxxxGetHtml,
  dedupeCxxxStreams,
  extractDirectMediaFromText,
  extractSubtitlesFromText,
  handleCxxxStreamError,
  inferQuality,
  inferStreamType,
} from "../cxxxCommon";
import { resolveCxxxEmbed } from "../extractors/cxxxEmbeds";
import { ProviderContext, Stream } from "../../providers/types";

const BASE_URL = "https://hentai.pro";

async function extractNhPlayer(
  dataId: string,
  referer: string,
  providerContext: ProviderContext,
  signal?: AbortSignal,
): Promise<Stream[]> {
  const playerUrl = `https://nhplayer.com/${dataId.replace(/^\/+/, "")}`;
  const html = await cxxxGetHtml(providerContext, playerUrl, {
    referer,
    signal,
  });
  const streams: Stream[] = [];
  const subs = extractSubtitlesFromText(html, playerUrl);
  const fileMatch = /file:\s*["']([^"']+)["']/i.exec(html);
  if (fileMatch?.[1]) {
    const link = absUrl(fileMatch[1], playerUrl);
    if (link) {
      streams.push({
        server: "HentaiPro (NHPlayer)",
        link,
        type: inferStreamType(link),
        quality: inferQuality(link),
        headers: {
          "User-Agent": CXXX_UA,
          Referer: "https://nhplayer.com/",
        },
        ...(subs ? { subtitles: subs } : {}),
      });
    }
  }
  if (streams.length === 0) {
    return extractDirectMediaFromText(
      html,
      playerUrl,
      "HentaiPro (NHPlayer)",
      "https://nhplayer.com/",
    );
  }
  return streams;
}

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
    const iframe = absUrl(
      $("div.videoplayer-container > iframe").first().attr("src"),
      link,
    );
    if (!iframe) return [];

    const streams: Stream[] = [];
    try {
      const iframeHtml = await cxxxGetHtml(providerContext, iframe, {
        referer: link,
        signal,
      });
      const $i = providerContext.cheerio.load(iframeHtml);
      const dataIds: string[] = [];
      $i("div.servers li").each((_: number, el: any) => {
        const id = $i(el).attr("data-id")?.trim();
        if (id) dataIds.push(id);
      });
      for (const dataId of dataIds) {
        try {
          const found = await extractNhPlayer(
            dataId,
            iframe,
            providerContext,
            signal,
          );
          streams.push(...found);
        } catch {
          // Ignore single failing server.
        }
      }
    } catch {
      // Fallback below.
    }

    if (streams.length === 0) {
      return resolveCxxxEmbed(
        iframe,
        providerContext,
        link,
        signal,
        "HentaiPro",
      );
    }

    return dedupeCxxxStreams(streams);
  } catch (err) {
    handleCxxxStreamError("HentaiPro", err);
  }
}
