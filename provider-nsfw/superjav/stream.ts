import {
  CXXX_UA,
  absUrl,
  cleanText,
  cxxxGet,
  cxxxGetHtml,
  dedupeCxxxStreams,
  getOrigin,
  handleCxxxStreamError,
  inferQuality,
} from "../cxxxCommon";
import { resolveCxxxEmbed } from "../extractors/cxxxEmbeds";
import type { ProviderContext, Stream, TextTracks } from "../../providers/types";
import { BASE_URL } from "./posts";

const SUBTITLECAT_URL = "https://www.subtitlecat.com";

async function resolveEmturbovid(
  url: string,
  providerContext: ProviderContext,
  signal?: AbortSignal,
): Promise<Stream[]> {
  try {
    const res = await cxxxGet(providerContext, url, {
      referer: `${getOrigin(url)}/`,
      signal,
    });
    if (!res.text) return [];
    const $ = providerContext.cheerio.load(res.text);
    const hash = $("#video_player").attr("data-hash") || "";
    const resolved = absUrl(hash, res.url || url);
    if (!resolved) return [];
    return [
      {
        server: "Emturbovid",
        link: resolved,
        type: "m3u8",
        quality: inferQuality(resolved),
        headers: {
          "User-Agent": CXXX_UA,
          Referer: `${getOrigin(res.url || url)}/`,
        },
      },
    ];
  } catch {
    return [];
  }
}

async function fetchSubtitleCat(
  title: string,
  providerContext: ProviderContext,
  signal?: AbortSignal,
): Promise<TextTracks | undefined> {
  try {
    const code = /([a-zA-Z]+-\d+)/.exec(title)?.[1];
    if (!code) return undefined;
    const searchRes = await cxxxGet(
      providerContext,
      `${SUBTITLECAT_URL}/index.php?search=${encodeURIComponent(code)}`,
      { timeout: 10000, signal },
    );
    if (!searchRes.text) return undefined;
    const $ = providerContext.cheerio.load(searchRes.text);
    let matchHref = "";
    $("td a").each((_: number, el: any) => {
      if (matchHref) return;
      const a = $(el);
      if (a.text().toUpperCase().includes(code.toUpperCase())) {
        matchHref = absUrl(a.attr("href"), SUBTITLECAT_URL);
      }
    });
    if (!matchHref) return undefined;
    const pageRes = await cxxxGet(providerContext, matchHref, {
      timeout: 8000,
      signal,
    });
    if (!pageRes.text) return undefined;
    const $p = providerContext.cheerio.load(pageRes.text);
    const subs: TextTracks = [];
    $p(".col-md-6.col-lg-4").each((_: number, el: any) => {
      const box = $p(el);
      const lang = cleanText(
        box.find(".sub-single span:nth-child(2)").text(),
      ).replace(/👍|👎/g, "").trim();
      const dl = box.find(".sub-single span:nth-child(3) a").first();
      if (cleanText(dl.text()) === "Download") {
        const uri = absUrl(dl.attr("href"), SUBTITLECAT_URL);
        if (uri) {
          subs.push({
            title: lang || "Subtitle",
            language: (lang || "en").slice(0, 2).toLowerCase(),
            type: "application/x-subrip",
            uri,
          });
        }
      }
    });
    return subs.length > 0 ? subs : undefined;
  } catch {
    return undefined;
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
    const title = cleanText($("head > title").text());

    const dataLinks: string[] = [];
    $("a.btn-server").each((_: number, el: any) => {
      const d = String($(el).attr("data-link") || "").trim();
      if (d) dataLinks.push(d);
    });

    const embedUrls: string[] = [];
    $("iframe[src]").each((_: number, el: any) => {
      const src = absUrl($(el).attr("src"), link);
      if (src && !/google|facebook/i.test(src)) embedUrls.push(src);
    });

    await Promise.all(
      dataLinks.slice(0, 10).map(async (rawLink) => {
        try {
          const gateway = `https://lk1.supremejav.com/supjav.php?l=${encodeURIComponent(rawLink)}`;
          const gateRes = await cxxxGet(providerContext, gateway, {
            referer: `${BASE_URL}/`,
            signal,
          });
          const olid = /var\s+OLID\s*=\s*'([^']+)'/.exec(gateRes.text)?.[1];
          if (!olid) return;
          const fetchUrl = `https://lk1.supremejav.com/supjav.php?c=${olid.split("").reverse().join("")}`;
          const redirRes = await providerContext.axios.get(fetchUrl, {
            headers: { "User-Agent": CXXX_UA, Referer: gateway },
            maxRedirects: 0,
            validateStatus: () => true,
            signal,
          });
          const loc = (redirRes?.headers?.location as string | undefined) || "";
          const resolved = absUrl(loc, gateway);
          if (resolved) embedUrls.push(resolved);
        } catch {
          // Continue with remaining servers.
        }
      }),
    );

    const unique = Array.from(new Set(embedUrls)).slice(0, 10);
    const [nested, subtitles] = await Promise.all([
      Promise.all(
        unique.map(async (u) => {
          if (/emturbovid\./i.test(u)) {
            const em = await resolveEmturbovid(u, providerContext, signal);
            if (em.length > 0) return em;
          }
          return resolveCxxxEmbed(
            u,
            providerContext,
            `${BASE_URL}/`,
            signal,
            "SupJav",
          );
        }),
      ),
      fetchSubtitleCat(title, providerContext, signal),
    ]);

    const streams = dedupeCxxxStreams(nested.flat());
    if (subtitles && subtitles.length > 0) {
      for (const s of streams) {
        if (!s.subtitles) s.subtitles = subtitles;
      }
    }
    return streams;
  } catch (err) {
    handleCxxxStreamError("SuperJav", err);
  }
};
