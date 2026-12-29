import {
  CXXX_UA,
  absUrl,
  cleanText,
  cxxxGet,
  dedupeCxxxStreams,
  handleCxxxStreamError,
  inferQuality,
} from "../cxxxCommon";
import { resolveCxxxEmbed } from "../extractors/cxxxEmbeds";
import type { ProviderContext, Stream } from "../../providers/types";
import { isExcludedText, isExcludedUrl } from "./meta";
import { getXPrimeBaseUrl } from "./posts";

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

function pixelDrainDownload(link: string): string | null {
  if (link.includes("/api/file/")) return link;
  const id = link.split("/").pop()?.split("?")[0] || "";
  if (!id) return null;
  const host = /^(https?:\/\/[^/]+)/i.exec(link)?.[1] || "https://pixeldrain.com";
  return `${host}/api/file/${id}?download`;
}

function extractTargetUrl(script: string): string | null {
  const dbl = /url\s*=\s*atob\s*\(\s*atob\s*\(\s*['"]([^'"]+)['"]\s*\)\s*\)/.exec(
    script,
  )?.[1];
  if (dbl) {
    const s2 = decodeBase64(decodeBase64(dbl)).trim();
    if (/^https?:\/\//i.test(s2)) return s2;
  }
  const sgl = /url\s*=\s*atob\s*\(\s*['"]([^'"]+)['"]\s*\)/.exec(script)?.[1];
  if (sgl) {
    const s1 = decodeBase64(sgl).trim();
    if (/^https?:\/\//i.test(s1)) return s1;
  }
  const raw = /url\s*=\s*['"]([^'"]+)['"]/.exec(script)?.[1];
  if (raw && /^https?:\/\//i.test(raw)) return raw;
  return null;
}

async function resolveFastDl(
  url: string,
  providerContext: ProviderContext,
  referer: string,
  label: string,
  signal?: AbortSignal,
): Promise<Stream[]> {
  try {
    if (url.includes("link=")) {
      const direct = url.split("link=")[1].split("&")[0];
      if (/^https?:\/\//i.test(direct)) {
        return [
          {
            server: label ? `FastDL ${label}` : "FastDL",
            link: direct,
            type: "mp4",
            quality: inferQuality(label),
            headers: { "User-Agent": CXXX_UA },
          },
        ];
      }
    }
    const res = await cxxxGet(providerContext, url, { referer, signal });
    const reurl = /var\s+reurl\s*=\s*["']([^"']+)["']/.exec(res.text)?.[1];
    if (!reurl) return [];
    const direct = reurl.includes("link=")
      ? reurl.split("link=")[1].split("&")[0]
      : reurl;
    if (!/^https?:\/\//i.test(direct)) return [];
    return [
      {
        server: label ? `FastDL ${label}` : "FastDL",
        link: direct,
        type: "mp4",
        quality: inferQuality(label),
        headers: { "User-Agent": CXXX_UA },
      },
    ];
  } catch {
    return [];
  }
}

async function resolveVCloud(
  url: string,
  providerContext: ProviderContext,
  referer: string,
  signal?: AbortSignal,
): Promise<Stream[]> {
  try {
    let href = url;
    if (href.includes("api/index.php")) {
      const first = await cxxxGet(providerContext, url, { referer, signal });
      const $f = providerContext.cheerio.load(first.text || "");
      const next = $f("div.main h4 a").first().attr("href");
      if (next) href = absUrl(next, url);
    }
    const res = await cxxxGet(providerContext, href, { referer, signal });
    const $ = providerContext.cheerio.load(res.text || "");
    const script =
      $("script:contains('url')").first().text() ||
      $("script:contains('atob')").first().text() ||
      $("script:contains('location')").first().text() ||
      res.text ||
      "";
    const targetUrl = extractTargetUrl(script) || href;
    const docRes =
      targetUrl !== href
        ? await cxxxGet(providerContext, targetUrl, { referer: href, signal })
        : res;
    const docHtml = docRes.text || "";
    const $d = providerContext.cheerio.load(docHtml);
    const header = cleanText($d("div.card-header").first().text());
    const quality = inferQuality(header);
    const out: Stream[] = [];

    const anchors: Array<{ href: string; text: string }> = [];
    $d("div.card-body a[href]").each((_: number, el: any) => {
      const a = $d(el);
      const l = absUrl(a.attr("href"), targetUrl);
      const t = cleanText(a.text());
      if (l && !/bit\.ly|t\.me|google\.com|snvhost/i.test(l)) {
        anchors.push({ href: l, text: t });
      }
    });

    await Promise.all(
      anchors.slice(0, 10).map(async ({ href: l, text }) => {
        if (/fsl|fastserver|pdl server|s3 server|mega server/i.test(text)) {
          out.push({
            server: text,
            link: l,
            type: "mp4",
            quality,
            headers: { "User-Agent": CXXX_UA },
          });
        } else if (/buzzserver|fastdl/i.test(text)) {
          out.push(
            ...(await resolveFastDl(l, providerContext, targetUrl, header, signal)),
          );
        } else if (/pixeldra|pixel/i.test(text) || l.includes("pixeldrain.")) {
          const pxl = /var\s+pxl\s*=\s*["']([^"']+)["']/.exec(docHtml)?.[1] || l;
          const direct = pixelDrainDownload(pxl);
          if (direct) {
            out.push({
              server: "PixelDrain",
              link: direct,
              type: "mp4",
              quality,
              headers: { "User-Agent": CXXX_UA },
            });
          }
        } else if (/10gbps|gpdl|hubcloud/i.test(`${text} ${l}`)) {
          try {
            const gRes = await cxxxGet(providerContext, l, {
              referer: targetUrl,
              signal,
            });
            const finalU = gRes.url || l;
            let direct = finalU.includes("link=")
              ? finalU.split("link=")[1].split("&")[0]
              : "";
            if (!direct) {
              const $g = providerContext.cheerio.load(gRes.text || "");
              const btn =
                $g("a[href*='googleusercontent'], a[href*='dl.php?link=']")
                  .first()
                  .attr("href") || "";
              direct = btn.includes("link=")
                ? btn.split("link=")[1].split("&")[0]
                : btn;
            }
            if (direct && /^https?:\/\//i.test(direct)) {
              out.push({
                server: "HubCloud 10Gbps",
                link: direct,
                type: "mp4",
                quality,
                headers: { "User-Agent": CXXX_UA },
              });
            }
          } catch {
            // Skip failed mirror.
          }
        }
      }),
    );

    return out;
  } catch {
    return [];
  }
}

async function resolveOne(
  url: string,
  providerContext: ProviderContext,
  baseUrl: string,
  signal?: AbortSignal,
): Promise<Stream[]> {
  if (url.includes("pixeldrain.")) {
    const direct = pixelDrainDownload(url);
    return direct
      ? [
          {
            server: "PixelDrain",
            link: direct,
            type: "mp4",
            quality: "auto",
            headers: { "User-Agent": CXXX_UA },
          },
        ]
      : [];
  }
  if (url.includes("fastdl")) {
    return resolveFastDl(url, providerContext, `${baseUrl}/`, "", signal);
  }
  if (/vcloud|hubcloud|hubdrive/i.test(url)) {
    return resolveVCloud(url, providerContext, `${baseUrl}/`, signal);
  }

  const direct = await resolveCxxxEmbed(
    url,
    providerContext,
    `${baseUrl}/`,
    signal,
    "XPrimeHub",
  );
  if (direct.length > 0) return direct;

  // Intermediate landing page (nexdrive / genxfm etc.)
  try {
    const res = await cxxxGet(providerContext, url, {
      referer: `${baseUrl}/`,
      timeout: 12000,
      signal,
    });
    if (!res.text) return [];
    const $ = providerContext.cheerio.load(res.text);
    const pageLabel = cleanText($("title").text().split(/–\s*Nexdrive|-\s*Nexdrive/i)[0]);
    const innerUrls: string[] = [];
    $(
      "a.xp-download-btn, button.btn, a.btn, a.button, h2 a, h4 a, h5 a, div.card-body a, a[href]",
    ).each((_: number, el: any) => {
      const node = $(el);
      const tag = String(node.prop("tagName") || "").toLowerCase();
      const href = absUrl(
        tag === "a" ? node.attr("href") : node.closest("a").attr("href"),
        url,
      );
      if (href && !isExcludedUrl(href) && !isExcludedText(node.text())) {
        innerUrls.push(href);
      }
    });
    const nested = await Promise.all(
      Array.from(new Set(innerUrls))
        .slice(0, 8)
        .map(async (u) => {
          if (u.includes("pixeldrain.")) {
            const d = pixelDrainDownload(u);
            return d
              ? [
                  {
                    server: "PixelDrain",
                    link: d,
                    type: "mp4",
                    quality: inferQuality(pageLabel),
                    headers: { "User-Agent": CXXX_UA },
                  },
                ]
              : [];
          }
          if (u.includes("fastdl")) {
            return resolveFastDl(u, providerContext, url, pageLabel, signal);
          }
          if (/vcloud|hubcloud|hubdrive/i.test(u)) {
            return resolveVCloud(u, providerContext, url, signal);
          }
          return resolveCxxxEmbed(u, providerContext, url, signal, "XPrimeHub");
        }),
    );
    return nested.flat();
  } catch {
    return [];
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
    const baseUrl = await getXPrimeBaseUrl(providerContext, signal);
    const urls = Array.from(
      new Set(
        String(link || "")
          .split(/\|\|\||,/)
          .map((s) => s.trim())
          .filter((s) => /^https?:\/\//i.test(s)),
      ),
    ).slice(0, 10);

    const nested = await Promise.all(
      urls.map((u) => resolveOne(u, providerContext, baseUrl, signal)),
    );
    return dedupeCxxxStreams(nested.flat());
  } catch (err) {
    handleCxxxStreamError("XPrimeHub", err);
  }
};
