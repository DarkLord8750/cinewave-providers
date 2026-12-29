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
import { resolveCxxxEmbed } from "../extractors/cxxxEmbeds";
import { ProviderContext, Stream } from "../../providers/types";

const BASE_URL = "https://hentaihaven.xxx";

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
    const $ = providerContext.cheerio.load(html);
    const iframeSrc = absUrl(
      $("div.player_logic_item iframe").first().attr("src"),
      link,
    );
    if (!iframeSrc) return [];

    const playerHtml = await cxxxGetHtml(providerContext, iframeSrc, {
      referer: link,
      signal,
    });
    const reA = /var\s+en\s*=\s*'([^']*)'/;
    const reB = /var\s+iv\s*=\s*'([^']*)'/;
    const a = reA.exec(playerHtml)?.[1]?.trim() || "";
    const b = reB.exec(playerHtml)?.[1]?.trim() || "";

    const streams: Stream[] = [];
    if (a && b) {
      const formBody = `action=zarat_get_data_player_ajax&a=${encodeURIComponent(a)}&b=${encodeURIComponent(b)}`;
      const apiRes = await cxxxPost(
        providerContext,
        `${BASE_URL}/wp-content/plugins/player-logic/api.php`,
        formBody,
        {
          referer: iframeSrc,
          signal,
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            "User-Agent": CXXX_UA,
            Origin: BASE_URL,
            "Sec-Fetch-Mode": "cors",
          },
        },
      );
      const parsed = parseJsonSafe<{
        data?: {
          sources?: { src?: string; type?: string; label?: string }[];
        };
      }>(apiRes.data ?? apiRes.text);

      const sources = parsed?.data?.sources || [];
      for (const s of sources) {
        const src = absUrl(s?.src, BASE_URL);
        if (!src) continue;
        const label = String(s?.label || "").trim();
        const quality = inferQuality(label || src);
        streams.push({
          server: label ? `HentaiHaven (${label})` : "HentaiHaven m3u8",
          link: src,
          type: inferStreamType(src, s?.type || "m3u8"),
          quality,
          headers: {
            "User-Agent": CXXX_UA,
            Referer: `${BASE_URL}/`,
          },
        });
      }
    }

    if (streams.length === 0) {
      return resolveCxxxEmbed(
        iframeSrc,
        providerContext,
        link,
        signal,
        "HentaiHaven",
      );
    }

    return dedupeCxxxStreams(streams);
  } catch (err) {
    handleCxxxStreamError("HentaiHaven", err);
  }
}
