import {
  CXXX_UA,
  absUrl,
  cxxxGet,
  dedupeCxxxStreams,
  getOrigin,
  handleCxxxStreamError,
  inferQuality,
  inferStreamType,
  isCloudflareBlock,
} from "../cxxxCommon";
import { resolveCxxxEmbed } from "../extractors/cxxxEmbeds";
import { mapWithConcurrency } from "../../providers/http";
import type { ProviderContext, Stream } from "../../providers/types";
import { BASE_URL } from "./catalog";

function extractPixelDrainId(link: string): string {
  const clean = link.split(/[?#]/)[0].replace(/\/+$/, "");
  return clean.split("/").pop() || "";
}

async function resolveHubCloud(
  url: string,
  providerContext: ProviderContext,
  signal?: AbortSignal,
): Promise<Stream[]> {
  const out: Stream[] = [];
  try {
    let href = url;
    if (/api\/index\.php/i.test(href)) {
      const apiRes = await cxxxGet(providerContext, url, { referer: `${BASE_URL}/`, signal });
      if (apiRes.status >= 200 && apiRes.status < 400 && !isCloudflareBlock(apiRes.status, apiRes.text)) {
        const $api = providerContext.cheerio.load(apiRes.text);
        const found = absUrl($api("div.main h4 a").first().attr("href"), url);
        if (found) href = found;
      }
    }

    const res = await cxxxGet(providerContext, href, { referer: `${BASE_URL}/`, signal });
    if (res.status < 200 || res.status >= 400 || isCloudflareBlock(res.status, res.text)) return out;
    const $ = providerContext.cheerio.load(res.text);

    let scriptData = "";
    $("script").each((_: number, el: any) => {
      const txt = $(el).html() || "";
      if (txt.includes("url") || txt.includes("location")) scriptData += `\n${txt}`;
    });
    const urlMatch = /var\s+url\s*=\s*'([^']*)'/.exec(scriptData);
    const targetUrl = urlMatch?.[1] ? absUrl(urlMatch[1], href) : href;

    let doc$ = $;
    let docUrl = href;
    if (targetUrl && targetUrl !== href) {
      const targetRes = await cxxxGet(providerContext, targetUrl, { referer: href, signal });
      if (targetRes.status >= 200 && targetRes.status < 400 && !isCloudflareBlock(targetRes.status, targetRes.text)) {
        doc$ = providerContext.cheerio.load(targetRes.text);
        docUrl = targetRes.url || targetUrl;
      }
    }

    const size = doc$("i#size").first().text().trim();
    const labelExtra = size ? ` [${size}]` : "";
    const buttons = doc$("div.card-body h2 a.btn, a.btn, a[href*='download'], a[href*='token']").toArray();

    for (const btnEl of buttons.slice(0, 12)) {
      const btn = doc$(btnEl);
      const btnLink = absUrl(btn.attr("href"), docUrl);
      const text = btn.text().trim();
      if (!btnLink) continue;

      if (/pixel/i.test(text) || /pixeldrain\.com/i.test(btnLink)) {
        const id = extractPixelDrainId(btnLink);
        if (id) {
          out.push({
            server: `PixelDrain${labelExtra}`,
            link: `https://pixeldrain.com/api/file/${id}?download`,
            type: inferStreamType(btnLink, "mp4"),
            quality: inferQuality(`${text} ${size}`),
            headers: { "User-Agent": CXXX_UA },
          });
        }
        continue;
      }

      if (/buzzserver|fastdl/i.test(text)) {
        try {
          const probeRes = await providerContext.axios.get(`${btnLink.replace(/\/+$/, "")}/download`, {
            headers: { "User-Agent": CXXX_UA, Referer: btnLink },
            maxRedirects: 0,
            timeout: 12000,
            signal,
            validateStatus: () => true,
          });
          let dlink = String(probeRes?.headers?.["hx-redirect"] || probeRes?.headers?.["HX-Redirect"] || "");
          if (!dlink) {
            const locRes = await providerContext.axios.get(btnLink, {
              headers: { "User-Agent": CXXX_UA, Referer: href },
              maxRedirects: 0,
              timeout: 12000,
              signal,
              validateStatus: () => true,
            });
            dlink = String(locRes?.headers?.location || locRes?.headers?.Location || "");
          }
          const origin = getOrigin(btnLink);
          const fullStream = dlink ? (dlink.startsWith("http") ? dlink : `${origin}${dlink}`) : btnLink;
          out.push({
            server: `BuzzServer${labelExtra}`,
            link: fullStream,
            type: inferStreamType(fullStream),
            quality: inferQuality(`${text} ${size}`),
            headers: { "User-Agent": CXXX_UA, Referer: btnLink },
          });
        } catch {
          // Ignore single mirror failure.
        }
        continue;
      }

      if (/fsl|fastserver|direct/i.test(text)) {
        out.push({
          server: `${text || "FastServer"}${labelExtra}`,
          link: btnLink,
          type: inferStreamType(btnLink),
          quality: inferQuality(`${text} ${size}`),
          headers: { "User-Agent": CXXX_UA, Referer: href },
        });
        continue;
      }

      const resolved = await resolveCxxxEmbed(btnLink, providerContext, href, signal, text || "Happy2hub");
      out.push(...resolved);
    }
  } catch {
    // Return any resolved mirrors so far.
  }
  return out;
}

async function resolveOne(
  rawLink: string,
  providerContext: ProviderContext,
  signal?: AbortSignal,
  depth = 0,
): Promise<Stream[]> {
  if (depth > 2) return [];
  const link = rawLink.trim();
  if (!/^https?:\/\//i.test(link)) return [];

  if (/pixeldrain\.com/i.test(link)) {
    const id = extractPixelDrainId(link);
    if (!id) return [];
    return [
      {
        server: "PixelDrain",
        link: `https://pixeldrain.com/api/file/${id}?download`,
        type: "mp4",
        quality: "auto",
        headers: { "User-Agent": CXXX_UA },
      },
    ];
  }

  if (/hubcloud|vcloud|hubdrive/i.test(link)) {
    return resolveHubCloud(link, providerContext, signal);
  }

  const direct = await resolveCxxxEmbed(link, providerContext, `${BASE_URL}/`, signal, "Happy2hub");
  if (direct.length > 0) return direct;

  if (/happy2hub|download|links|\/\/go\./i.test(link)) {
    try {
      const res = await cxxxGet(providerContext, link, {
        referer: `${BASE_URL}/`,
        timeout: 15000,
        signal,
      });
      if (res.status < 200 || res.status >= 400 || isCloudflareBlock(res.status, res.text)) return [];
      const finalUrl = res.url || link;
      if (finalUrl !== link && /pixeldrain|hubcloud|vcloud/i.test(finalUrl)) {
        return resolveOne(finalUrl, providerContext, signal, depth + 1);
      }

      const $ = providerContext.cheerio.load(res.text);
      const out: Stream[] = [];
      const nextTargets: string[] = [];

      $("video source[src], source[src]").each((_: number, el: any) => {
        const src = absUrl($(el).attr("src"), finalUrl);
        if (src) {
          out.push({
            server: "Happy2hub Direct",
            link: src,
            type: inferStreamType(src),
            quality: inferQuality(src),
            headers: { "User-Agent": CXXX_UA, Referer: finalUrl },
          });
        }
      });

      $("iframe[src]").each((_: number, el: any) => {
        const src = absUrl($(el).attr("src"), finalUrl);
        if (src) nextTargets.push(src);
      });

      $("a[href]").each((_: number, el: any) => {
        const h = absUrl($(el).attr("href"), finalUrl);
        if (
          h &&
          !/happy2hub|\/tag\//i.test(h) &&
          /pixeldrain|hubcloud|vcloud|voe|streamtape|streamwish|dood|filelions|vidhide|fastdl|gofile/i.test(h)
        ) {
          nextTargets.push(h);
        }
      });

      for (const target of Array.from(new Set(nextTargets)).slice(0, 8)) {
        const sub = await resolveOne(target, providerContext, signal, depth + 1);
        out.push(...sub);
      }
      return out;
    } catch {
      return [];
    }
  }

  return [];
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
    const linksList = Array.from(
      new Set(
        link
          .split(",")
          .map((s) => s.trim())
          .filter((s) => /^https?:\/\//i.test(s)),
      ),
    ).slice(0, 10);

    const results = await mapWithConcurrency(linksList, 4, (item) =>
      resolveOne(item, providerContext, signal, 0),
    );
    return dedupeCxxxStreams(results.flat());
  } catch (err) {
    handleCxxxStreamError("Happy2hub", err);
  }
};
