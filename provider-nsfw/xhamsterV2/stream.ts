import {
  CXXX_UA,
  absUrl,
  cleanText,
  cxxxGetHtml,
  dedupeCxxxStreams,
  extractDirectMediaFromText,
  inferQuality,
  inferStreamType,
  parseJsonSafe,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { ProviderContext, Stream, TextTracks } from "../../providers/types";

const BASE = "https://vi.xhspot.com";
const PROVIDER = "xHamster V2";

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
    const raw = ($("script#initials-script").html() || "")
      .trim()
      .replace(/^window\.initials\s*=\s*/, "")
      .replace(/;\s*$/, "");
    const initials = parseJsonSafe<any>(raw);
    const headers: Record<string, string> = { Referer: link, "User-Agent": CXXX_UA };

    const tracks = initials?.xplayerSettings?.subtitles?.tracks;
    const subtitles: TextTracks = [];
    if (Array.isArray(tracks)) {
      for (const track of tracks) {
        const uri = absUrl(track?.urls?.vtt, link);
        if (!uri) continue;
        const lang = cleanText(track?.lang || track?.label || "en");
        subtitles.push({
          title: cleanText(track?.label || lang || "Subtitle"),
          language: lang.slice(0, 2).toLowerCase() || "en",
          type: "text/vtt",
          uri,
        });
      }
    }

    const streams: Stream[] = [];
    const sources = initials?.xplayerSettings?.sources;
    const hlsUrl = absUrl(sources?.hls?.h264?.url, link);
    if (hlsUrl) {
      streams.push({
        server: `${PROVIDER} HLS`,
        link: hlsUrl,
        type: inferStreamType(hlsUrl, "m3u8"),
        quality: inferQuality(hlsUrl),
        headers,
        ...(subtitles.length > 0 ? { subtitles } : {}),
      });
    }

    const standardList = sources?.standard?.h264;
    if (Array.isArray(standardList)) {
      for (const item of standardList) {
        const url = absUrl(item?.url, link);
        if (!url) continue;
        const qLabel = cleanText(item?.quality || "");
        streams.push({
          server: qLabel ? `${PROVIDER} MP4 ${qLabel}` : `${PROVIDER} MP4`,
          link: url,
          type: inferStreamType(url, "mp4"),
          quality: inferQuality(`${qLabel} ${url}`),
          headers,
          ...(subtitles.length > 0 ? { subtitles } : {}),
        });
      }
    }

    if (streams.length === 0) {
      return extractDirectMediaFromText(html, link, PROVIDER, link);
    }
    return dedupeCxxxStreams(streams);
  } catch (err) {
    throwProviderError(PROVIDER, "getStream", err);
  }
};
