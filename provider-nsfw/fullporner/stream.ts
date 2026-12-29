import {
  CXXX_UA,
  absUrl,
  cxxxGet,
  cxxxGetHtml,
  dedupeCxxxStreams,
  inferQuality,
  inferStreamType,
} from "../cxxxCommon";
import { resolveCxxxEmbed } from "../extractors/cxxxEmbeds";
import { throwProviderError } from "../../providers/providerErrors";
import { ProviderContext, Stream } from "../../providers/types";

const BASE = "https://fullporner.com";
const PROVIDER = "FullPorner";

export const getStream = async function ({
  link,
  signal,
  providerContext,
}: {
  link: string;
  type: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
  isDownload?: boolean;
}): Promise<Stream[]> {
  try {
    const html = await cxxxGetHtml(providerContext, link, { referer: `${BASE}/`, signal });
    const $ = providerContext.cheerio.load(html);
    const iframeSrc = absUrl(
      $("div.video-block div.single-video-left div.single-video iframe").first().attr("src") || "",
      link,
    );
    if (!iframeSrc) return [];

    const iframeRes = await cxxxGet(providerContext, iframeSrc, { referer: link, signal });
    const idMatch = /var\s+id\s*=\s*"([^"]+)"/.exec(iframeRes.text || "");
    if (idMatch) {
      const embedUrl = `https://www.porntrex.com/embed/${idMatch[1]}`;
      const ptRes = await cxxxGet(providerContext, embedUrl, { referer: iframeSrc, signal });
      const body = ptRes.text || "";
      const streams: Stream[] = [];
      const headers: Record<string, string> = { Referer: embedUrl, "User-Agent": CXXX_UA };
      const re = /(?:video_url|video_alt_url|video_alt_url\d+):\s*'([^']+)'/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(body)) !== null) {
        const raw = m[1].replace(/\\\//g, "/");
        if (raw.startsWith("function/0/")) continue;
        const url = absUrl(raw, embedUrl);
        if (!url) continue;
        const quality = inferQuality(url);
        streams.push({
          server: quality !== "auto" ? `${PROVIDER} (${quality}p)` : PROVIDER,
          link: url,
          type: inferStreamType(url),
          quality,
          headers,
        });
      }
      if (streams.length > 0) return dedupeCxxxStreams(streams);
    }

    return await resolveCxxxEmbed(iframeSrc, providerContext, link, signal, PROVIDER);
  } catch (err) {
    throwProviderError(PROVIDER, "getStream", err);
  }
};
