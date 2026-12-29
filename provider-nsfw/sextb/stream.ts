import {
  CXXX_UA,
  absUrl,
  cxxxGet,
  cxxxGetHtml,
  cxxxPost,
  dedupeCxxxStreams,
  handleCxxxStreamError,
  inferQuality,
} from "../cxxxCommon";
import { resolveCxxxEmbed } from "../extractors/cxxxEmbeds";
import type { ProviderContext, Stream } from "../../providers/types";
import { BASE_URL } from "./posts";

async function resolveStbturbo(
  url: string,
  providerContext: ProviderContext,
  signal?: AbortSignal,
): Promise<Stream[]> {
  try {
    const res = await cxxxGet(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    if (!res.text) return [];
    const $ = providerContext.cheerio.load(res.text);
    const raw = $("#video_player").attr("data-hash") || "";
    const resolved = absUrl(raw, res.url || url);
    if (!resolved) return [];
    return [
      {
        server: "Stbturbo",
        link: resolved,
        type: "m3u8",
        quality: inferQuality(resolved),
        headers: { "User-Agent": CXXX_UA, Referer: res.url || url },
      },
    ];
  } catch {
    return [];
  }
}

export const getStream = async ({
  link,
  signal,
  providerContext,
}: {
  link: string;
  type?: string;
  signal?: AbortSignal;
  isDownload?: boolean;
  providerContext: ProviderContext;
}): Promise<Stream[]> => {
  try {
    const html = await cxxxGetHtml(providerContext, link, {
      referer: `${BASE_URL}/`,
      signal,
    });
    const $ = providerContext.cheerio.load(html);
    const ajaxUrl = `${BASE_URL}/ajax/player`;
    const buttons = $(".episode-list .btn-player");
    const sourceId = String(buttons.first().attr("data-source") || "").trim();

    const embedUrls: string[] = [];
    const jobs: Array<{ episode: string; filmId: string }> = [];
    buttons.each((_: number, el: any) => {
      const episode = String($(el).attr("data-id") || "").trim();
      if (episode && sourceId) jobs.push({ episode, filmId: sourceId });
    });

    await Promise.all(
      jobs.slice(0, 8).map(async ({ episode, filmId }) => {
        try {
          const res = await cxxxPost(
            providerContext,
            ajaxUrl,
            `episode=${encodeURIComponent(episode)}&filmId=${encodeURIComponent(filmId)}`,
            {
              referer: link,
              headers: {
                "Content-Type": "application/x-www-form-urlencoded",
                "X-Requested-With": "XMLHttpRequest",
              },
              signal,
            },
          );
          const $p = providerContext.cheerio.load(res.text || "");
          const rawSrc = $p("iframe").first().attr("src") || "";
          const cleaned = rawSrc
            .replace(/\\"/g, "")
            .replace(/\\\//g, "/")
            .split("?")[0];
          const url = absUrl(cleaned, BASE_URL);
          if (url) embedUrls.push(url);
        } catch {
          // Skip failing server.
        }
      }),
    );

    const unique = Array.from(new Set(embedUrls)).slice(0, 10);
    const nested = await Promise.all(
      unique.map(async (u) => {
        if (/stbturbo\./i.test(u)) {
          const st = await resolveStbturbo(u, providerContext, signal);
          if (st.length > 0) return st;
        }
        return resolveCxxxEmbed(u, providerContext, `${BASE_URL}/`, signal, "Sextb");
      }),
    );

    return dedupeCxxxStreams(nested.flat());
  } catch (err) {
    handleCxxxStreamError("Sextb", err);
  }
};
