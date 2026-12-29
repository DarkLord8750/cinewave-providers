import {
  CXXX_UA,
  absUrl,
  cxxxGet,
  dedupeCxxxStreams,
  getOrigin,
  handleCxxxStreamError,
  inferQuality,
  unpackAllPackedJs,
} from "../cxxxCommon";
import { resolveCxxxEmbed } from "../extractors/cxxxEmbeds";
import type { ProviderContext, Stream } from "../../providers/types";
import { BASE_URL } from "./posts";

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
    const n1 = (e1 << 2) | (e2 >> 4);
    out += String.fromCharCode(n1);
    if (e3 !== 64 && e3 >= 0) {
      const n2 = ((e2 & 15) << 4) | (e3 >> 2);
      out += String.fromCharCode(n2);
      if (e4 !== 64 && e4 >= 0) {
        const n3 = ((e3 & 3) << 6) | e4;
        out += String.fromCharCode(n3);
      }
    }
  }
  return out;
}

function resolveSearcho(page: string): string | null {
  const cid = /cid:\s*'([a-z0-9]+)'/i.exec(page)?.[1];
  const rtype = /rtype:\s*'([a-z]+)'/i.exec(page)?.[1];
  if (!cid || !rtype) return null;
  const keyMatches = Array.from(page.matchAll(/'(data-[a-z0-9]+)'/gi)).slice(
    0,
    3,
  );
  if (keyMatches.length < 3) return null;
  const elMatch = new RegExp(`id="${cid}"[^>]*`, "i").exec(page);
  if (!elMatch) return null;
  const token = keyMatches
    .map((m) => new RegExp(`${m[1]}="([^"]*)"`, "i").exec(elMatch[0])?.[1] || "")
    .join("");
  if (token.length < 6) return null;
  const reversed = token.split("").reverse().join("");
  return `${BASE_URL}/searcho/?${rtype}r=${reversed}`;
}

function extractPackedHls(body: string, embedUrl: string): string | null {
  const unpacked = `${body}\n${unpackAllPackedJs(body)}`;
  const hls4 = /"hls4"\s*:\s*"([^"]+)"/.exec(unpacked)?.[1];
  const hls2 = /"hls2"\s*:\s*"(https[^"]+)"/.exec(unpacked)?.[1];
  if (hls4) {
    return hls4.startsWith("http") ? hls4 : absUrl(hls4, embedUrl);
  }
  return hls2 || null;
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
    const pageRes = await cxxxGet(providerContext, link, {
      referer: `${BASE_URL}/`,
      signal,
    });
    const pageBody = pageRes.text;
    const streams: Stream[] = [];

    const b64Matches = Array.from(
      pageBody.matchAll(/"iframe_url":"([A-Za-z0-9+/=]+)"/g),
    );
    const searchoUrls: string[] = [];
    const seen = new Set<string>();
    for (const m of b64Matches) {
      const decoded = decodeBase64(m[1]).trim();
      if (/^https?:\/\//i.test(decoded) && !seen.has(decoded)) {
        seen.add(decoded);
        searchoUrls.push(decoded);
      }
    }

    const directIframes = Array.from(
      pageBody.matchAll(/<iframe[^>]+src=["'](https?:\/\/[^"']+)["']/gi),
    )
      .map((m) => m[1])
      .filter(
        (u) => !/jav\.guru|google|disqus|doubleclick/i.test(u),
      );

    await Promise.all(
      directIframes.slice(0, 6).map(async (iframe) => {
        const found = await resolveCxxxEmbed(
          iframe,
          providerContext,
          `${BASE_URL}/`,
          signal,
          "JavGuru",
        );
        streams.push(...found);
      }),
    );

    await Promise.all(
      searchoUrls.slice(0, 8).map(async (searcho, index) => {
        try {
          const searchoResp = await cxxxGet(providerContext, searcho, {
            referer: `${BASE_URL}/`,
            signal,
          });
          const sp = searchoResp.text;
          const realSrc =
            resolveSearcho(sp) ||
            /(?:window\.location(?:\.href)?\s*=|location\.replace\()\s*['"](https?:\/\/[^'"]+)/i.exec(
              sp,
            )?.[1] ||
            /<iframe[^>]+src=["'](https?:\/\/[^'"]+)/i.exec(sp)?.[1] ||
            (searchoResp.url && !searchoResp.url.includes("jav.guru")
              ? searchoResp.url
              : null);
          if (!realSrc) return;

          const resp = await cxxxGet(providerContext, realSrc, {
            referer: searcho,
            signal,
          });
          const embedUrl = resp.url || realSrc;
          const hls = embedUrl.includes("vide0.net")
            ? null
            : extractPackedHls(resp.text, embedUrl);

          if (hls) {
            const origin = getOrigin(embedUrl);
            streams.push({
              server: `Server ${index + 1}`,
              link: hls,
              type: "m3u8",
              quality: inferQuality(hls),
              headers: {
                "User-Agent": CXXX_UA,
                Referer: embedUrl,
                ...(origin ? { Origin: origin } : {}),
              },
            });
          } else {
            const resolved = await resolveCxxxEmbed(
              embedUrl,
              providerContext,
              `${BASE_URL}/`,
              signal,
              `Server ${index + 1}`,
            );
            streams.push(...resolved);
          }
        } catch {
          // Continue trying remaining servers.
        }
      }),
    );

    return dedupeCxxxStreams(streams);
  } catch (err) {
    handleCxxxStreamError("JavGuru", err);
  }
};
