import {
  CXXX_UA,
  absUrl,
  cleanText,
  cxxxGet,
  cxxxGetHtml,
  dedupeCxxxStreams,
  unpackAllPackedJs,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { ProviderContext, Stream, TextTracks } from "../../providers/types";

const BASE = "https://missav.ws";
const SUBTITLE_CAT_URL = "https://www.subtitlecat.com";
const PROVIDER = "MissAV V2";

async function fetchSubtitleCat(
  title: string,
  providerContext: ProviderContext,
  signal?: AbortSignal,
): Promise<TextTracks | undefined> {
  try {
    const codeMatch = /([a-zA-Z]+-\d+)/.exec(title);
    if (!codeMatch) return undefined;
    const javCode = codeMatch[1];
    const searchRes = await cxxxGet(
      providerContext,
      `${SUBTITLE_CAT_URL}/index.php?search=${encodeURIComponent(javCode)}`,
      { timeout: 10000, signal },
    );
    if (searchRes.status < 200 || searchRes.status >= 400 || !searchRes.text) return undefined;
    const $ = providerContext.cheerio.load(searchRes.text);
    const matchHref = $("td a")
      .toArray()
      .map((el: any) => ({ text: cleanText($(el).text()), href: $(el).attr("href") || "" }))
      .find((item) => item.text.toLowerCase().includes(javCode.toLowerCase()) && item.href);
    if (!matchHref) return undefined;

    const detailUrl = absUrl(matchHref.href, `${SUBTITLE_CAT_URL}/`);
    if (!detailUrl) return undefined;
    const detailRes = await cxxxGet(providerContext, detailUrl, { timeout: 8000, signal });
    if (detailRes.status < 200 || detailRes.status >= 400 || !detailRes.text) return undefined;
    const $$ = providerContext.cheerio.load(detailRes.text);
    const tracks: TextTracks = [];
    const seen = new Set<string>();
    $$(".col-md-6.col-lg-4").each((_: number, elem: any) => {
      const box = $$(elem);
      const lang = cleanText(box.find(".sub-single span:nth-child(2)").text()).replace(/[\u{1F44D}\u{1F44E}]/gu, "").trim() || "Subtitle";
      const dl = box.find(".sub-single span:nth-child(3) a").first();
      if (cleanText(dl.text()) !== "Download") return;
      const uri = absUrl(dl.attr("href") || "", `${SUBTITLE_CAT_URL}/`);
      if (!uri || seen.has(uri)) return;
      seen.add(uri);
      tracks.push({
        title: lang,
        language: lang.toLowerCase().slice(0, 2) || "en",
        type: uri.toLowerCase().includes(".vtt") ? "text/vtt" : "application/x-subrip",
        uri,
      });
    });
    return tracks.length > 0 ? tracks : undefined;
  } catch {
    return undefined;
  }
}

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
    const unpacked = unpackAllPackedJs(html);
    const sourceText = unpacked || html;

    const extracted: { key: string; url: string }[] = [];
    const sourceRe = /source(\w*)\s*=\s*\\?['"](https?:\/\/[^'"\\]+\.m3u8[^'"\\]*)\\?['"]/gi;
    let m: RegExpExecArray | null;
    while ((m = sourceRe.exec(sourceText)) !== null) {
      extracted.push({ key: m[1] || "", url: m[2] });
    }
    extracted.sort((a, b) => Number(a.key.length > 0) - Number(b.key.length > 0));

    const uuidRe = /surrit\.com\\?\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i;
    const uuidMatch = uuidRe.exec(unpacked) || uuidRe.exec(html);
    const uuid = uuidMatch ? uuidMatch[1] : "";

    const ordered: string[] = [];
    const seen = new Set<string>();
    const addCandidate = (u: string) => {
      if (u && !seen.has(u)) {
        seen.add(u);
        ordered.push(u);
      }
    };
    for (const item of extracted) addCandidate(item.url);
    if (uuid) {
      addCandidate(`https://c.surrit.com/${uuid}/playlist.m3u8`);
      addCandidate(`https://b.surrit.com/${uuid}/playlist.m3u8`);
      addCandidate(`https://surrit.com/${uuid}/playlist.m3u8`);
    }

    const hlsHeaders: Record<string, string> = {
      Origin: BASE,
      Referer: `${BASE}/`,
      "User-Agent": CXXX_UA,
    };

    let playable = "";
    for (const candidate of ordered) {
      try {
        const res = await cxxxGet(providerContext, candidate, {
          headers: hlsHeaders,
          timeout: 12000,
          signal,
        });
        if (res.status >= 200 && res.status < 400 && res.text.trimStart().startsWith("#EXTM3U")) {
          playable = candidate;
          break;
        }
      } catch {
        // Try next candidate host.
      }
    }
    if (!playable && ordered.length > 0) {
      playable = ordered[0];
    }

    const $ = providerContext.cheerio.load(html);
    const ogTitle = cleanText($('meta[property="og:title"]').attr("content") || "");
    const subtitles = ogTitle ? await fetchSubtitleCat(ogTitle, providerContext, signal) : undefined;

    const streams: Stream[] = [];
    if (playable) {
      streams.push({
        server: PROVIDER,
        link: playable,
        type: "m3u8",
        quality: "auto",
        headers: hlsHeaders,
        ...(subtitles ? { subtitles } : {}),
      });
    }
    return dedupeCxxxStreams(streams);
  } catch (err) {
    throwProviderError(PROVIDER, "getStream", err);
  }
};
