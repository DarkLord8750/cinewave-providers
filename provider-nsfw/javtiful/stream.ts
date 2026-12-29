import {
  CXXX_UA,
  absUrl,
  cxxxGetHtml,
  cxxxPost,
  dedupeCxxxStreams,
  handleCxxxStreamError,
  inferQuality,
  inferStreamType,
  parseJsonSafe,
} from "../cxxxCommon";
import { ProviderContext, Stream } from "../../providers/types";

const BASE_URL = "https://javtiful.com";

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
    const endpoint =
      /"endpoint"\s*:\s*"(\/video\/\d+\/playback)"/.exec(html)?.[1] || "";
    const ticket = /"ticket"\s*:\s*"([^"]+)"/.exec(html)?.[1] || "";
    if (!endpoint || !ticket) return [];

    const res = await cxxxPost(
      providerContext,
      `${BASE_URL}${endpoint}`,
      `ticket=${encodeURIComponent(ticket)}`,
      {
        referer: link,
        signal,
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Origin: BASE_URL,
          "X-Requested-With": "XMLHttpRequest",
          "User-Agent": CXXX_UA,
        },
      },
    );

    const parsed = parseJsonSafe<{
      success?: boolean;
      sources?: { src?: string; type?: string; size?: number; label?: string }[];
    }>(res.data ?? res.text);

    const sources = Array.isArray(parsed?.sources) ? parsed!.sources! : [];
    const streams: Stream[] = [];
    for (const s of sources) {
      const src = absUrl(s?.src, BASE_URL);
      if (!src) continue;
      const quality = s?.size ? String(s.size) : inferQuality(s?.label || src);
      streams.push({
        server: s?.label ? `Javtiful (${s.label})` : "Javtiful",
        link: src,
        type: inferStreamType(src, s?.type),
        quality,
        headers: {
          "User-Agent": CXXX_UA,
          Referer: `${BASE_URL}/`,
        },
      });
    }

    return dedupeCxxxStreams(streams);
  } catch (err) {
    handleCxxxStreamError("Javtiful", err);
  }
}
