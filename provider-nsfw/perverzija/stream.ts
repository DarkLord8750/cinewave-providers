import {
  CXXX_UA,
  absUrl,
  cxxxGetHtml,
  dedupeCxxxStreams,
  handleCxxxStreamError,
} from "../cxxxCommon";
import { resolveCxxxEmbed } from "../extractors/cxxxEmbeds";
import type { ProviderContext, Stream } from "../../providers/types";

const BASE_URL = "https://tube.perverzija.com";

async function extractXtremestream(
  iframeUrl: string,
  referer: string,
  providerContext: ProviderContext,
  signal?: AbortSignal,
): Promise<Stream[]> {
  const html = await cxxxGetHtml(providerContext, iframeUrl, {
    referer,
    signal,
  });
  const idMatch = /var\s+video_id\s*=\s*`([^`]+)`/i.exec(html);
  const loaderMatch = /var\s+m3u8_loader_url\s*=\s*`([^`]+)`/i.exec(html);
  if (!idMatch?.[1] || !loaderMatch?.[1]) return [];

  const videoId = idMatch[1];
  const loaderUrl = loaderMatch[1];
  const resolutions = ["1080", "720", "480"];
  return resolutions.map((q) => ({
    server: `Xtremestream (${q}p)`,
    link: `${loaderUrl}/${videoId}&q=${q}`,
    type: "m3u8",
    quality: q,
    headers: {
      "User-Agent": CXXX_UA,
      Accept: "*/*",
      Referer: iframeUrl,
    },
  }));
}

export const getStream = async ({
  link,
  signal,
  providerContext,
}: {
  link: string;
  type?: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Stream[]> => {
  try {
    const html = await cxxxGetHtml(providerContext, link, {
      referer: `${BASE_URL}/`,
      signal,
    });
    const $ = providerContext.cheerio.load(html);
    const iframeUrl = absUrl(
      $("div#player-embed iframe").first().attr("src"),
      link,
    );
    if (!iframeUrl) return [];

    try {
      const xtreme = await extractXtremestream(
        iframeUrl,
        link,
        providerContext,
        signal,
      );
      if (xtreme.length > 0) return dedupeCxxxStreams(xtreme);
    } catch {
      // Fall back to generic embed extraction.
    }

    return dedupeCxxxStreams(
      await resolveCxxxEmbed(
        iframeUrl,
        providerContext,
        link,
        signal,
        "Xtremestream",
      ),
    );
  } catch (err) {
    handleCxxxStreamError("Perverzija", err);
  }
};
