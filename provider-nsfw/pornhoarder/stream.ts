import {
  absUrl,
  cxxxGetHtml,
  cxxxPost,
  extractDirectMediaFromText,
} from "../cxxxCommon";
import { resolveCxxxEmbeds } from "../extractors/cxxxEmbeds";
import { throwProviderError } from "../../providers/providerErrors";
import { ProviderType, Stream } from "../../providers/types";

const BASE_URL = "https://ww3.pornhoarder.org";
const PROVIDER_NAME = "Pornhoarder";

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
    const playerFrames: string[] = [];
    const seenFrames = new Set<string>();
    const addFrame = (raw: string) => {
      const full = absUrl(raw, link);
      if (full && !seenFrames.has(full)) {
        seenFrames.add(full);
        playerFrames.push(full);
      }
    };

    addFrame($(".video-player iframe").first().attr("src") || "");

    const serverLinks: string[] = [];
    $(".video-detail-servers li a[href]").each((_: number, el: any) => {
      const href = absUrl($(el).attr("href"), BASE_URL);
      if (href && serverLinks.length < 6) serverLinks.push(href);
    });

    await Promise.all(
      serverLinks.map(async (serverPage) => {
        try {
          const sHtml = await cxxxGetHtml(providerContext, serverPage, {
            referer: link,
            signal,
          });
          const $s = providerContext.cheerio.load(sHtml);
          addFrame($s(".video-player iframe").first().attr("src") || "");
        } catch {
          // Ignore broken alternate server page.
        }
      }),
    );

    const embedUrls: string[] = [];
    const seenEmbeds = new Set<string>();
    await Promise.all(
      playerFrames.map(async (frameUrl) => {
        try {
          const postRes = await cxxxPost(providerContext, frameUrl, "play=", {
            referer: link,
            signal,
            headers: {
              "Content-Type": "application/x-www-form-urlencoded",
            },
          });
          const $p = providerContext.cheerio.load(postRes.text);
          const hoster = absUrl($p("iframe").first().attr("src"), frameUrl);
          if (hoster && !seenEmbeds.has(hoster)) {
            seenEmbeds.add(hoster);
            embedUrls.push(hoster);
          }
        } catch {
          // Fallback to trying frameUrl directly if POST fails.
          if (!seenEmbeds.has(frameUrl)) {
            seenEmbeds.add(frameUrl);
            embedUrls.push(frameUrl);
          }
        }
      }),
    );

    if (embedUrls.length > 0) {
      const resolved = await resolveCxxxEmbeds(embedUrls, providerContext, `${BASE_URL}/`, signal);
      if (resolved.length > 0) return resolved;
    }

    return extractDirectMediaFromText(html, link, PROVIDER_NAME, `${BASE_URL}/`);
  } catch (err) {
    throwProviderError(PROVIDER_NAME, "getStream", err);
  }
};
