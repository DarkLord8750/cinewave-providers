import {
  CXXX_UA,
  absUrl,
  cxxxGetHtml,
  dedupeCxxxStreams,
  extractDirectMediaFromText,
  extractSubtitlesFromText,
  handleCxxxStreamError,
  inferQuality,
} from "../cxxxCommon";
import { resolveCxxxEmbed } from "../extractors/cxxxEmbeds";
import type { ProviderContext, Stream, TextTracks } from "../../providers/types";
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
    const embedHref = absUrl($('meta[itemprop="embedURL"]').attr("content"), link);

    if (embedHref) {
      const embedHtml = await cxxxGetHtml(providerContext, embedHref, {
        referer: `${BASE_URL}/`,
        signal,
      });
      const vidMatch = /video_id\s*=\s*['"`](\w+)['"`]\s*;/.exec(embedHtml);
      const loaderMatch = /m3u8_loader_url\s*=\s*['"`]([^'"`]+)['"`]\s*;/.exec(embedHtml);

      const subtitles: TextTracks = [];
      const seenSubs = new Set<string>();
      const subRe = /^(?!.*\/\/file).*?file:\s*["']([^"']*\.vtt)["']/gim;
      let sm: RegExpExecArray | null;
      while ((sm = subRe.exec(embedHtml)) !== null) {
        const subUrl = absUrl(sm[1], embedHref);
        if (subUrl && /subtitles/i.test(subUrl) && !seenSubs.has(subUrl)) {
          seenSubs.add(subUrl);
          subtitles.push({
            title: "English",
            language: "en",
            type: "text/vtt",
            uri: subUrl,
          });
        }
      }
      const fallbackSubs = subtitles.length > 0 ? subtitles : extractSubtitlesFromText(embedHtml, embedHref);

      if (vidMatch && loaderMatch) {
        const m3u8Url = absUrl(`${loaderMatch[1]}${vidMatch[1]}`, embedHref);
        if (m3u8Url) {
          return dedupeCxxxStreams([
            {
              server: "Asianpinay",
              link: m3u8Url,
              type: "m3u8",
              quality: inferQuality(m3u8Url),
              ...(fallbackSubs && fallbackSubs.length > 0 ? { subtitles: fallbackSubs } : {}),
              headers: {
                "User-Agent": CXXX_UA,
                Referer: `${BASE_URL}/`,
              },
            },
          ]);
        }
      }

      const resolved = await resolveCxxxEmbed(embedHref, providerContext, `${BASE_URL}/`, signal, "Asianpinay");
      if (resolved.length > 0) return dedupeCxxxStreams(resolved);
    }

    return extractDirectMediaFromText(html, link, "Asianpinay", `${BASE_URL}/`);
  } catch (err) {
    handleCxxxStreamError("Asianpinay", err);
  }
};
