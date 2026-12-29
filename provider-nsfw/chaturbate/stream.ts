import {
  CXXX_UA,
  cxxxGetHtml,
  extractDirectMediaFromText,
  handleCxxxStreamError,
} from "../cxxxCommon";
import type { ProviderContext, Stream } from "../../providers/types";

const BASE_URL = "https://chaturbate.com";

function unescapeUnicode(input: string): string {
  return input
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex: string) =>
      String.fromCharCode(parseInt(hex, 16)),
    )
    .replace(/\\\//g, "/")
    .replace(/\\"/g, '"');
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
    let dossierRaw = "";

    $("script").each((_: number, el: any) => {
      if (dossierRaw) return;
      const content = $(el).html() || "";
      const marker = 'window.initialRoomDossier = "';
      const idx = content.indexOf(marker);
      if (idx === -1) return;
      const tail = content.slice(idx + marker.length);
      const end = tail.indexOf(";");
      dossierRaw = end !== -1 ? tail.slice(0, end) : tail;
    });

    if (dossierRaw) {
      const unescaped = unescapeUnicode(dossierRaw);
      const m = /"hls_source"\s*:\s*"([^"]+\.m3u8[^"]*)"/i.exec(unescaped);
      if (m?.[1]) {
        return [
          {
            server: "Chaturbate Live",
            link: m[1],
            type: "m3u8",
            quality: "auto",
            tag: "LIVE",
            headers: {
              "User-Agent": CXXX_UA,
              Referer: `${BASE_URL}/`,
            },
          },
        ];
      }
    }

    const fallback = extractDirectMediaFromText(
      unescapeUnicode(html),
      link,
      "Chaturbate Live",
      `${BASE_URL}/`,
    ).filter((s) => s.type === "m3u8");
    return fallback.map((s) => ({ ...s, tag: "LIVE" }));
  } catch (err) {
    handleCxxxStreamError("Chaturbate Live", err);
  }
};
