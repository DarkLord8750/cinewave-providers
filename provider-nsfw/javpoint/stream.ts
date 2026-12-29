import {
  CXXX_UA,
  absUrl,
  cxxxGet,
  cxxxGetHtml,
  dedupeCxxxStreams,
  getOrigin,
  handleCxxxStreamError,
  inferQuality,
  unpackAllPackedJs,
} from "../cxxxCommon";
import { resolveCxxxEmbed, resolveCxxxEmbeds } from "../extractors/cxxxEmbeds";
import type { ProviderContext, Stream } from "../../providers/types";
import { JAVGURU_URL } from "./posts";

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

async function resolveXuploadOrEmbed(
  url: string,
  providerContext: ProviderContext,
  referer: string,
  signal?: AbortSignal,
): Promise<Stream[]> {
  if (/streamhgjav|earnvidjavgg|javclan|streamhihi/i.test(url)) {
    try {
      const res = await cxxxGet(providerContext, url, { referer, signal });
      const unpacked = `${res.text}\n${unpackAllPackedJs(res.text)}`;
      const hls4 = /"hls4"\s*:\s*"([^"]+)"/.exec(unpacked)?.[1];
      const hls2 = /"hls2"\s*:\s*"(https[^"]+)"/.exec(unpacked)?.[1];
      const link = hls4
        ? hls4.startsWith("http")
          ? hls4
          : absUrl(hls4, res.url || url)
        : hls2;
      if (link) {
        return [
          {
            server: "Xupload",
            link,
            type: "m3u8",
            quality: inferQuality(link),
            headers: { "User-Agent": CXXX_UA, Referer: url },
          },
        ];
      }
    } catch {
      // Fallback below.
    }
  }
  return resolveCxxxEmbed(url, providerContext, referer, signal);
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
    const origin = getOrigin(link);
    const referer = origin ? `${origin}/` : "";
    const html = await cxxxGetHtml(providerContext, link, { referer, signal });
    const $ = providerContext.cheerio.load(html);
    const lower = link.toLowerCase();

    if (lower.includes("jav.guru")) {
      const streams: Stream[] = [];
      const b64Matches = Array.from(
        html.matchAll(/"iframe_url":"([^"]+)"/g),
      );
      const targets = Array.from(
        new Set(
          b64Matches
            .map((m) => decodeBase64(m[1]).trim())
            .filter((u) => /^https?:\/\//i.test(u)),
        ),
      ).slice(0, 8);

      await Promise.all(
        targets.map(async (target) => {
          try {
            const iframeRes = await cxxxGet(providerContext, target, {
              referer: target,
              signal,
            });
            const body = iframeRes.text;
            const olid = /var\s+OLID\s*=\s*'([^']+)'/.exec(body)?.[1];
            const reqPrefix = body
              .split("iframe")[1]
              ?.split('src="')[1]
              ?.split("'+OLID")[0];
            if (olid && reqPrefix) {
              const rev = olid.split("").reverse().join("");
              const redirRes = await providerContext.axios.get(
                `${reqPrefix}${rev}`,
                {
                  headers: { "User-Agent": CXXX_UA, Referer: target },
                  maxRedirects: 0,
                  validateStatus: () => true,
                  signal,
                },
              );
              const loc =
                (redirRes?.headers?.location as string | undefined) || "";
              if (loc && /\.m3u8?/i.test(loc)) {
                streams.push({
                  server: "Javguru",
                  link: loc,
                  type: "m3u8",
                  quality: inferQuality(loc),
                  headers: { "User-Agent": CXXX_UA, Referer: `${JAVGURU_URL}/` },
                });
                return;
              }
              if (loc) {
                streams.push(
                  ...(await resolveXuploadOrEmbed(
                    loc,
                    providerContext,
                    target,
                    signal,
                  )),
                );
              }
            }
          } catch {
            // Skip failed server.
          }
        }),
      );
      return dedupeCxxxStreams(streams);
    }

    const urls: string[] = [];

    if (lower.includes("javdoe")) {
      const onclick = $(".button_choice_server").first().attr("onclick") || "";
      const playEmbed =
        /'(https?:\/\/[^']+)'/.exec(onclick)?.[1] ||
        /'(.*?)'/.exec(onclick)?.[1];
      if (playEmbed) {
        try {
          const embedUrl = absUrl(playEmbed, link);
          const sourcesHtml = await cxxxGetHtml(providerContext, embedUrl, {
            referer: link,
            signal,
          });
          const $s = providerContext.cheerio.load(sourcesHtml);
          $s("li.button_choice_server").each((_: number, el: any) => {
            const oc = String($s(el).attr("onclick") || "");
            const m = /playEmbed\('([^']+)'\)/.exec(oc);
            if (m?.[1]) urls.push(absUrl(m[1], embedUrl));
          });
        } catch {
          // Continue to iframe fallback.
        }
      }
    }

    $("div.pframe iframe, iframe[src]").each((_: number, el: any) => {
      const src = absUrl($(el).attr("src"), link);
      if (src && !/google|facebook/i.test(src)) urls.push(src);
    });

    if (lower.includes("javgg")) {
      const expanded: string[] = [];
      for (const u of urls) {
        if (u.includes("javggvideo.xyz")) {
          try {
            const res = await cxxxGet(providerContext, u, { referer, signal });
            const playUrl = /urlPlay\s*=\s*'([^']+)'/.exec(res.text)?.[1];
            if (playUrl) {
              expanded.push(absUrl(playUrl, u));
              continue;
            }
          } catch {
            // Fallback to original URL.
          }
        }
        expanded.push(u);
      }
      return await resolveCxxxEmbeds(
        expanded,
        providerContext,
        referer,
        signal,
        "JAVPoint",
      );
    }

    const unique = Array.from(new Set(urls.filter(Boolean))).slice(0, 10);
    const results = await Promise.all(
      unique.map((u) =>
        resolveXuploadOrEmbed(u, providerContext, referer, signal),
      ),
    );
    return dedupeCxxxStreams(results.flat());
  } catch (err) {
    handleCxxxStreamError("JAVPoint", err);
  }
};
