import {
  CXXX_UA,
  cxxxGetHtml,
  dedupeCxxxStreams,
  handleCxxxStreamError,
  inferQuality,
} from "../cxxxCommon";
import type { ProviderContext, Stream } from "../../providers/types";
import { BASE_URL } from "./catalog";

const STREAM_REFERER = "https://downloaddirect.xyz/";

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
    const re = /https?:\/\/video\.downloaddirect\.xyz\/[a-z0-9-]+\.mp4/gi;
    const streams: Stream[] = [];
    let match: RegExpExecArray | null;
    while ((match = re.exec(html)) !== null) {
      const url = match[0];
      streams.push({
        server: "Desihub",
        link: url,
        type: "mp4",
        quality: inferQuality(url),
        headers: {
          "User-Agent": CXXX_UA,
          Referer: STREAM_REFERER,
        },
      });
    }
    return dedupeCxxxStreams(streams);
  } catch (err) {
    handleCxxxStreamError("Desihub", err);
  }
};
