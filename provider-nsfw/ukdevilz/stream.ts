import {
  absUrl,
  cxxxGetHtml,
  dedupeCxxxStreams,
  extractDirectMediaFromText,
  handleCxxxStreamError,
  inferQuality,
  inferStreamType,
  parseJsonSafe,
} from "../cxxxCommon";
import type { ProviderContext, Stream } from "../../providers/types";

const BASE_URL = "https://ukdevilz.com";
const PLAYER_UA = "stagefright/1.2 (Linux;Android 13)";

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
    const streams: Stream[] = [];

    $("script").each((_: number, el: any) => {
      const data = $(el).html() || "";
      const idx = data.indexOf("window.playlist = ");
      if (idx === -1) return;
      const tail = data.slice(idx + "window.playlist = ".length);
      const end = tail.indexOf(";");
      const jsonStr = (end !== -1 ? tail.slice(0, end) : tail).trim();
      const obj = parseJsonSafe<{ sources?: { file?: string; label?: string }[] }>(
        jsonStr,
      );
      if (!obj || !Array.isArray(obj.sources)) return;
      for (const s of obj.sources) {
        const file = absUrl(s?.file, BASE_URL);
        if (!file) continue;
        const label = String(s?.label || "").trim();
        const quality = inferQuality(label || file);
        streams.push({
          server: label ? `UKDevilz (${label})` : "UKDevilz",
          link: file,
          type: inferStreamType(file),
          quality,
          headers: {
            "User-Agent": PLAYER_UA,
          },
        });
      }
    });

    if (streams.length === 0) {
      return extractDirectMediaFromText(html, link, "UKDevilz", `${BASE_URL}/`).map(
        (s) => ({
          ...s,
          headers: { "User-Agent": PLAYER_UA },
        }),
      );
    }

    return dedupeCxxxStreams(streams);
  } catch (err) {
    handleCxxxStreamError("UKDevilz", err);
  }
};
