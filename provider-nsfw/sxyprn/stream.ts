import {
  CXXX_UA,
  absUrl,
  cxxxGetHtml,
  dedupeCxxxStreams,
  handleCxxxStreamError,
  inferQuality,
  inferStreamType,
  parseJsonSafe,
} from "../cxxxCommon";
import { resolveCxxxEmbeds } from "../extractors/cxxxEmbeds";
import type { ProviderContext, Stream } from "../../providers/types";
import { BASE_URL } from "./posts";

function sumDigits(arg: string): number {
  const digits = String(arg || "").replace(/\D/g, "");
  let total = 0;
  for (let i = 0; i < digits.length; i++) {
    total += parseInt(digits[i], 10) || 0;
  }
  return total;
}

function decodeVnfoUrl(rawUrl: string): string {
  const parts = rawUrl.split("/");
  if (parts.length < 8) return "";
  parts[1] = `${parts[1]}8`;
  const num = parseInt(parts[5], 10);
  if (!Number.isFinite(num)) return "";
  parts[5] = String(num - (sumDigits(parts[6]) + sumDigits(parts[7])));
  return absUrl(parts.join("/"), BASE_URL);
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
    // Note: sxyprn.com currently sits behind Cloudflare verification.
    // cxxxGetHtml throws cleanly on CF challenge without attempting bypass.
    const html = await cxxxGetHtml(providerContext, link, {
      referer: `${BASE_URL}/`,
      signal,
    });
    const $ = providerContext.cheerio.load(html);
    const streams: Stream[] = [];

    const extUrls: string[] = [];
    $("div.post_el_wrap a.extlink").each((_: number, el: any) => {
      const href = absUrl($(el).attr("href"), link);
      if (href) extUrls.push(href);
    });
    if (extUrls.length > 0) {
      streams.push(
        ...(await resolveCxxxEmbeds(extUrls, providerContext, link, signal, "SxyPrn")),
      );
    }

    const vnfoAttr = $("span.vidsnfo").first().attr("data-vnfo") || "";
    const parsed = parseJsonSafe<Record<string, string>>(vnfoAttr);
    if (parsed) {
      const firstKey = Object.keys(parsed)[0];
      const rawUrl = firstKey ? parsed[firstKey] : "";
      const mediaUrl = rawUrl ? decodeVnfoUrl(rawUrl) : "";
      if (mediaUrl) {
        streams.push({
          server: "SxyPrn",
          link: mediaUrl,
          type: inferStreamType(mediaUrl),
          quality: inferQuality(mediaUrl),
          headers: { "User-Agent": CXXX_UA, Referer: `${BASE_URL}/` },
        });
      }
    }

    $("source[src], video[src]").each((_: number, el: any) => {
      const src = absUrl($(el).attr("src"), link);
      if (src) {
        streams.push({
          server: "SxyPrn Direct",
          link: src,
          type: inferStreamType(src),
          quality: inferQuality(src),
          headers: { "User-Agent": CXXX_UA, Referer: `${BASE_URL}/` },
        });
      }
    });

    return dedupeCxxxStreams(streams);
  } catch (err) {
    handleCxxxStreamError("SxyPrn", err);
  }
};
