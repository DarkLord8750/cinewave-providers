import {
  CXXX_UA,
  absUrl,
  cxxxGet,
  cxxxGetHtml,
  dedupeCxxxStreams,
  extractDirectMediaFromText,
  getOrigin,
  inferQuality,
  inferStreamType,
} from "../cxxxCommon";
import { resolveCxxxEmbed } from "../extractors/cxxxEmbeds";
import { throwProviderError } from "../../providers/providerErrors";
import { ProviderContext, ProviderType, Stream } from "../../providers/types";

const BASE_URL = "https://fxpornhd.com";
const PROVIDER_NAME = "FXPrnHD";

async function extractWatchStreamUs(
  url: string,
  referer: string,
  providerContext: ProviderContext,
  signal?: AbortSignal,
): Promise<Stream[]> {
  try {
    const res = await cxxxGet(providerContext, url, { referer, signal });
    if (res.status < 200 || res.status >= 400 || !res.text) return [];
    const normalized = res.text.replace(/\\\//g, "/");
    const match =
      /data-src="([^"]+\.m3u8[^"]*)"/i.exec(normalized) ||
      /"src"\s*:\s*"([^"]+\.m3u8[^"]*)"/i.exec(normalized);
    if (!match) {
      return extractDirectMediaFromText(res.text, url, "WatchStreamUs", `${getOrigin(url)}/`);
    }
    const streamUrl = absUrl(match[1], url);
    if (!streamUrl) return [];
    return [
      {
        server: "WatchStreamUs",
        link: streamUrl,
        type: "m3u8",
        quality: inferQuality(streamUrl),
        headers: { Referer: url, "User-Agent": CXXX_UA },
      },
    ];
  } catch {
    return [];
  }
}

export const getStream = async function ({
  link,
  signal,
  providerContext,
}: Parameters<ProviderType["GetStream"]>[0]): Promise<Stream[]> {
  try {
    const html = await cxxxGetHtml(providerContext, link, {
      referer: `${BASE_URL}/`,
      signal,
    });
    const $ = providerContext.cheerio.load(html);
    const streams: Stream[] = [];

    const iframe = absUrl($("div.responsive-player iframe").first().attr("src"), link);
    if (iframe) {
      if (iframe.startsWith(BASE_URL)) {
        const innerHtml = await cxxxGetHtml(providerContext, iframe, {
          referer: link,
          signal,
        });
        const $inner = providerContext.cheerio.load(innerHtml);
        const videoSrc = absUrl($inner("video source").first().attr("src"), iframe);
        if (videoSrc) {
          streams.push({
            server: PROVIDER_NAME,
            link: videoSrc,
            type: inferStreamType(videoSrc),
            quality: inferQuality(videoSrc),
            headers: {
              Referer: `${BASE_URL}/`,
              Range: "bytes=0-",
              "User-Agent": CXXX_UA,
            },
          });
        }
      } else if (iframe.toLowerCase().includes("watchstreamus.com")) {
        streams.push(...(await extractWatchStreamUs(iframe, link, providerContext, signal)));
      } else {
        streams.push(...(await resolveCxxxEmbed(iframe, providerContext, `${BASE_URL}/`, signal)));
      }
    }

    const jwvpRaw = ($("[data-jwvp]").first().attr("data-jwvp") || "").replace(/\\\//g, "/");
    if (jwvpRaw) {
      const re = /"file"\s*:\s*"([^"]+)"[^}]*?"type"\s*:\s*"([^"]+)"/gi;
      let m: RegExpExecArray | null;
      while ((m = re.exec(jwvpRaw)) !== null) {
        const fileUrl = absUrl(m[1], link);
        if (!fileUrl) continue;
        const t = m[2].toLowerCase();
        streams.push({
          server: PROVIDER_NAME,
          link: fileUrl,
          type: t === "hls" || fileUrl.includes(".m3u8") ? "m3u8" : inferStreamType(fileUrl),
          quality: inferQuality(fileUrl),
          headers: { Referer: `${BASE_URL}/`, "User-Agent": CXXX_UA },
        });
      }
    }

    const deduped = dedupeCxxxStreams(streams);
    if (deduped.length > 0) return deduped;
    return extractDirectMediaFromText(html, link, PROVIDER_NAME, `${BASE_URL}/`);
  } catch (err) {
    throwProviderError(PROVIDER_NAME, "getStream", err);
  }
};
