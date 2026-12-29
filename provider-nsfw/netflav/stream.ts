import {
  CXXX_UA,
  absUrl,
  cxxxGetHtml,
  dedupeCxxxStreams,
  extractDirectMediaFromText,
  getOrigin,
  handleCxxxStreamError,
  inferQuality,
  unpackAllPackedJs,
} from "../cxxxCommon";
import { resolveCxxxEmbed } from "../extractors/cxxxEmbeds";
import { ProviderContext, Stream } from "../../providers/types";

const BASE_URL = "https://netflav.com";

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
    let embedUrl = link;
    if (/netflav\.com\/video/i.test(link)) {
      const pageHtml = await cxxxGetHtml(providerContext, link, {
        referer: `${BASE_URL}/`,
        cookie: "i18next=en",
        signal,
      });
      const $ = providerContext.cheerio.load(pageHtml);
      let src = "";
      $("script").each((_: number, el: any) => {
        const data = $(el).html() || "";
        if (data.includes(',"src":"https://')) {
          const idx = data.indexOf(',"src":"https://');
          const start = idx + ',"src":"'.length;
          const end = data.indexOf('"', start);
          if (end > start) src = data.slice(start, end);
        }
      });
      if (!src) return [];
      embedUrl = src;
    }

    const embedHtml = await cxxxGetHtml(providerContext, embedUrl, {
      referer: `${BASE_URL}/`,
      signal,
    });
    const unpacked = `${embedHtml}\n${unpackAllPackedJs(embedHtml)}`;
    const origin = getOrigin(embedUrl);
    const streams: Stream[] = [];

    for (const key of ["hls4", "hls2"]) {
      const m = new RegExp(`"${key}"\\s*:\\s*"([^"]+)"`).exec(unpacked);
      if (m?.[1]) {
        const url = absUrl(m[1], origin || embedUrl);
        if (url) {
          streams.push({
            server: `Netflav [${key}]`,
            link: url,
            type: "m3u8",
            quality: inferQuality(url),
            headers: {
              "User-Agent": CXXX_UA,
              Referer: `${origin || embedUrl}/`,
            },
          });
        }
      }
    }

    if (streams.length === 0) {
      const direct = extractDirectMediaFromText(
        embedHtml,
        embedUrl,
        "Netflav",
        `${origin || BASE_URL}/`,
      );
      if (direct.length > 0) return direct;
      return resolveCxxxEmbed(
        embedUrl,
        providerContext,
        `${BASE_URL}/`,
        signal,
        "Netflav",
      );
    }

    return dedupeCxxxStreams(streams);
  } catch (err) {
    handleCxxxStreamError("Netflav", err);
  }
}
