import {
  CXXX_UA,
  absUrl,
  cxxxGetHtml,
  cxxxPost,
  dedupeCxxxStreams,
  extractDirectMediaFromText,
  getOrigin,
  handleCxxxStreamError,
  inferQuality,
  inferStreamType,
  parseJsonSafe,
} from "../cxxxCommon";
import { resolveCxxxEmbed } from "../extractors/cxxxEmbeds";
import type { ProviderContext, Stream } from "../../providers/types";
import { getTellyBaseUrl } from "./catalog";

interface DooPlayerPayload {
  type?: string;
  post?: string;
  nume?: string;
  url?: string;
}

async function extractBigwarp(
  embedUrl: string,
  providerContext: ProviderContext,
  referer: string,
  signal?: AbortSignal,
): Promise<Stream[]> {
  try {
    const html = await cxxxGetHtml(providerContext, embedUrl, { referer, signal });
    const $ = providerContext.cheerio.load(html);
    let scriptData = "";
    $("script").each((_: number, el: any) => {
      const content = $(el).html() || "";
      if (content.includes("sources")) scriptData += `\n${content}`;
    });
    const m = /sources:\s*\[\s*\{?\s*file\s*:\s*["']([^"']+)["']/i.exec(scriptData);
    if (m && m[1]) {
      const mediaUrl = absUrl(m[1], embedUrl);
      if (mediaUrl) {
        return [
          {
            server: "Bigwarp",
            link: mediaUrl,
            type: inferStreamType(mediaUrl),
            quality: inferQuality(mediaUrl) === "auto" ? "1080" : inferQuality(mediaUrl),
            headers: {
              "User-Agent": CXXX_UA,
              Referer: referer || `${getOrigin(embedUrl)}/`,
            },
          },
        ];
      }
    }
    return extractDirectMediaFromText(html, embedUrl, "Bigwarp", referer);
  } catch {
    return [];
  }
}

export const getStream = async function ({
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
    if (!link) return [];
    const baseUrl = await getTellyBaseUrl(providerContext, signal);
    const payload = parseJsonSafe<DooPlayerPayload>(link);

    let iframeUrl = "";
    if (payload && payload.post && payload.nume) {
      const body =
        `action=doo_player_ajax` +
        `&post=${encodeURIComponent(payload.post)}` +
        `&nume=${encodeURIComponent(payload.nume)}` +
        `&type=${encodeURIComponent(payload.type || "movie")}`;
      const res = await cxxxPost(providerContext, `${baseUrl}/wp-admin/admin-ajax.php`, body, {
        referer: payload.url || `${baseUrl}/`,
        headers: {
          "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
          "X-Requested-With": "XMLHttpRequest",
          Accept: "*/*",
        },
        signal,
      });
      const json = parseJsonSafe<{ embed_url?: string }>(res.data ?? res.text);
      const embedHtml = String(json?.embed_url || "");
      if (embedHtml) {
        if (/^https?:\/\//i.test(embedHtml.trim())) {
          iframeUrl = embedHtml.trim();
        } else {
          const $ = providerContext.cheerio.load(embedHtml);
          iframeUrl = absUrl($("iframe").first().attr("src") || "", baseUrl);
        }
      }
    } else if (/^https?:\/\//i.test(link)) {
      iframeUrl = link;
    }

    if (!iframeUrl || /youtube\.com|youtu\.be/i.test(iframeUrl)) return [];

    if (/bigwarp\./i.test(iframeUrl)) {
      const s = await extractBigwarp(iframeUrl, providerContext, `${baseUrl}/`, signal);
      if (s.length > 0) return dedupeCxxxStreams(s);
    }

    const resolved = await resolveCxxxEmbed(
      iframeUrl,
      providerContext,
      `${baseUrl}/`,
      signal,
      "TellyHD",
    );
    return dedupeCxxxStreams(resolved);
  } catch (err) {
    handleCxxxStreamError("TollyPro", err);
  }
};
