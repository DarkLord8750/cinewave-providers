import {
  absUrl,
  cxxxGetHtml,
  dedupeCxxxStreams,
  extractDirectMediaFromText,
  inferQuality,
  inferStreamType,
  parseJsonSafe,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { ProviderContext, Stream } from "../../providers/types";

const BASE = "https://tyler-brown.com";
const PROVIDER = "NoodleMagazine";
const STAGEFRIGHT_UA = "stagefright/1.2 (Linux;Android 13)";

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
    const scriptText =
      $("script")
        .toArray()
        .map((el: any) => $(el).html() || "")
        .find((t: string) => t.includes("playlist")) || "";

    const playlistMatch = /window\.playlist\s*=\s*(\{[\s\S]*?\})\s*;/.exec(scriptText);
    const json = playlistMatch ? parseJsonSafe<any>(playlistMatch[1]) : null;
    const sources = Array.isArray(json?.sources) ? json.sources : [];
    const headers: Record<string, string> = { "User-Agent": STAGEFRIGHT_UA };
    const streams: Stream[] = [];

    for (const source of sources) {
      const file = absUrl(source?.file, link);
      if (!file) continue;
      const label = String(source?.label || "").trim();
      const quality = inferQuality(`${label} ${file}`);
      streams.push({
        server: label ? `${PROVIDER} (${label})` : PROVIDER,
        link: file,
        type: inferStreamType(file, "mp4"),
        quality,
        headers,
      });
    }

    if (streams.length === 0) {
      return extractDirectMediaFromText(html, link, PROVIDER, `${BASE}/`);
    }
    return dedupeCxxxStreams(streams);
  } catch (err) {
    throwProviderError(PROVIDER, "getStream", err);
  }
};
