import {
  CXXX_UA,
  absUrl,
  cxxxGetHtml,
  cxxxPost,
  dedupeCxxxStreams,
  extractDirectMediaFromText,
  handleCxxxStreamError,
  inferQuality,
  inferStreamType,
} from "../cxxxCommon";
import type { ProviderContext, Stream } from "../../providers/types";

const BASE_URL = "https://pornken.com";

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
    let scriptData = "";
    $("script").each((_: number, el: any) => {
      if (scriptData) return;
      const d = $(el).html() || "";
      if (d.includes("moviesiframe")) scriptData = d;
    });

    const numMatch = /num\s*:\s*['"]([^'"]+)['"]/.exec(scriptData);
    if (numMatch?.[1]) {
      const postRes = await cxxxPost(
        providerContext,
        `${BASE_URL}/hash-pornken`,
        `mix=moviesiframe&num=${encodeURIComponent(numMatch[1])}`,
        {
          referer: link,
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          signal,
        },
      );
      const iframeMatch = /<iframe[^>]+src=["']([^"']+)["']/i.exec(postRes.text);
      if (iframeMatch?.[1]) {
        const iframeUrl = absUrl(iframeMatch[1], BASE_URL);
        const iframeHtml = await cxxxGetHtml(providerContext, iframeUrl, {
          referer: link,
          signal,
        });
        const $iframe = providerContext.cheerio.load(iframeHtml);
        const streams: Stream[] = [];
        $iframe("video > source").each((_: number, el: any) => {
          const src = absUrl($iframe(el).attr("src"), iframeUrl);
          if (!src) return;
          const res = String($iframe(el).attr("res") || "").trim();
          const quality = inferQuality(res || src);
          streams.push({
            server: res ? `Pornken (${res})` : "Pornken",
            link: src,
            type: inferStreamType(src),
            quality,
            headers: {
              "User-Agent": CXXX_UA,
              Referer: link,
            },
          });
        });
        if (streams.length > 0) return dedupeCxxxStreams(streams);
        const direct = extractDirectMediaFromText(
          iframeHtml,
          iframeUrl,
          "Pornken",
          link,
        );
        if (direct.length > 0) return direct;
      }
    }

    return extractDirectMediaFromText(html, link, "Pornken", `${BASE_URL}/`);
  } catch (err) {
    handleCxxxStreamError("Pornken", err);
  }
};
