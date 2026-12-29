import {
  CXXX_UA,
  absUrl,
  cxxxGetHtml,
  dedupeCxxxStreams,
  extractDirectMediaFromText,
  handleCxxxStreamError,
  inferQuality,
  inferStreamType,
} from "../cxxxCommon";
import { resolveCxxxEmbed } from "../extractors/cxxxEmbeds";
import { ProviderContext, Stream } from "../../providers/types";

const BASE_URL = "https://yespornpleasexxx.com";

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
    const iframeEl = $("#post > div.wp-video > div > iframe").first();
    const iframe = absUrl(
      iframeEl.attr("data-litespeed-src") || iframeEl.attr("src"),
      link,
    );
    if (!iframe) {
      return extractDirectMediaFromText(
        html,
        link,
        "YesPornPlease",
        `${BASE_URL}/`,
      );
    }

    const iframeHtml = await cxxxGetHtml(providerContext, iframe, {
      referer: link,
      signal,
    });
    const $i = providerContext.cheerio.load(iframeHtml);
    const src = absUrl(
      $i("video a").first().attr("href") ||
        $i("video source").first().attr("src"),
      iframe,
    );
    if (src) {
      return dedupeCxxxStreams([
        {
          server: "YesPornPlease",
          link: src,
          type: inferStreamType(src),
          quality: inferQuality(src),
          headers: {
            "User-Agent": CXXX_UA,
            Referer: `${BASE_URL}/`,
          },
        },
      ]);
    }

    return resolveCxxxEmbed(
      iframe,
      providerContext,
      link,
      signal,
      "YesPornPlease",
    );
  } catch (err) {
    handleCxxxStreamError("YesPornPlease", err);
  }
}
