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
const B64_CHARS =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function decodeBase64(input: string): string {
  const clean = String(input || "").replace(/[^A-Za-z0-9+/=]/g, "");
  let out = "";
  let i = 0;
  while (i < clean.length) {
    const e1 = B64_CHARS.indexOf(clean[i++]);
    const e2 = B64_CHARS.indexOf(clean[i++]);
    const c3 = clean[i++];
    const c4 = clean[i++];
    const e3 = c3 === "=" ? 64 : B64_CHARS.indexOf(c3);
    const e4 = c4 === "=" ? 64 : B64_CHARS.indexOf(c4);
    if (e1 < 0 || e2 < 0) break;
    out += String.fromCharCode((e1 << 2) | (e2 >> 4));
    if (e3 !== 64 && e3 >= 0) {
      out += String.fromCharCode(((e2 & 15) << 4) | (e3 >> 2));
      if (e4 !== 64 && e4 >= 0) {
        out += String.fromCharCode(((e3 & 3) << 6) | e4);
      }
    }
  }
  return out;
}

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
    let finalLink = $("#video_player").attr("data-hash") || "";
    if (!finalLink) {
      finalLink =
        /var\s+urlPlay\s*=\s*['"]([^'"]+)['"]/.exec(res.text)?.[1] || "";
    }
    const resolved = absUrl(finalLink, res.url || url);
    if (!resolved) return [];
    return [
      {
        server: "Stbturbo",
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
    const title = cleanText(
      $('meta[property="og:title"]').attr("content") || $("title").text(),
    );

    const embedUrls: string[] = [];
    $(".button_style .button_choice_server").each((_: number, el: any) => {
      const raw = String($(el).attr("data-embed") || "").trim();
      if (!raw) return;
      const decoded = raw.startsWith("http") ? raw : decodeBase64(raw).trim();
      if (/^https?:\/\//i.test(decoded)) embedUrls.push(decoded);
    });

    $("iframe[src]").each((_: number, el: any) => {
      const src = absUrl($(el).attr("src"), link);
      if (src && !/google|facebook/i.test(src)) embedUrls.push(src);
    });

    const unique = Array.from(new Set(embedUrls)).slice(0, 10);
    const [streamsNested, subtitles] = await Promise.all([
      Promise.all(
        unique.map(async (u) => {
          if (/stbturbo\.|turbovid\./i.test(u)) {
            const st = await resolveStbturbo(u, providerContext, signal);
            if (st.length > 0) return st;
          }
          return resolveCxxxEmbed(u, providerContext, `${BASE_URL}/`, signal);
        }),
      ),
      fetchSubtitleCat(title, providerContext, signal),
    ]);

    const streams = dedupeCxxxStreams(streamsNested.flat());
    if (subtitles && subtitles.length > 0) {
      for (const s of streams) {
        if (!s.subtitles) s.subtitles = subtitles;
      }
    }
    return streams;
  } catch (err) {
    handleCxxxStreamError("JAVHd", err);
  }
};
