import {
  CXXX_UA,
  absUrl,
  cxxxGetHtml,
  dedupeCxxxStreams,
  handleCxxxStreamError,
  inferQuality,
  inferStreamType,
} from "../cxxxCommon";
import type { ProviderContext, Stream } from "../../providers/types";

const BASE_URL = "https://x-x-x.tube";
const COOKIE = "kt_tcookie=1; kt_is_visited=1";

function kvsDecryptUrl(rawUrl: string, licenseCode: string): string {
  if (!rawUrl.startsWith("function/0/")) return rawUrl;
  const urlPart = rawUrl.slice("function/0/".length);
  if (!licenseCode) return urlPart;

  const parts = urlPart.split("/");
  const getFileIndex = parts.indexOf("get_file");
  if (getFileIndex === -1 || getFileIndex + 2 >= parts.length) return urlPart;

  const hashToken = parts[getFileIndex + 2];
  if (hashToken.length < 32) return urlPart;

  const hash32 = hashToken.slice(0, 32).split("");
  const tail = hashToken.slice(32);

  const cleanLicense: number[] = [];
  for (let i = 0; i < licenseCode.length; i++) {
    const ch = licenseCode[i];
    if (ch >= "0" && ch <= "9") {
      cleanLicense.push(ch === "0" ? 1 : parseInt(ch, 10));
    }
  }
  if (cleanLicense.length === 0) return urlPart;

  const doubleLicense = cleanLicense.concat(cleanLicense);
  const indices: number[] = [];
  for (let i = 0; i < 32; i++) {
    let sum = 0;
    for (let k = 0; k <= i; k++) {
      sum += doubleLicense[k % doubleLicense.length];
    }
    indices.push((sum + i) % 32);
  }

  for (let i = 31; i >= 0; i--) {
    const swapIdx = indices[i];
    const tmp = hash32[i];
    hash32[i] = hash32[swapIdx];
    hash32[swapIdx] = tmp;
  }

  parts[getFileIndex + 2] = hash32.join("") + tail;
  return parts.join("/");
}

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
      cookie: COOKIE,
      signal,
    });
    const $ = providerContext.cheerio.load(html);
    const licenseCode =
      /license_code\s*:\s*['"]([^'"]+)['"]/.exec(html)?.[1] || "";
    const headers: Record<string, string> = {
      "User-Agent": CXXX_UA,
      Referer: link,
      Cookie: COOKIE,
    };
    const streams: Stream[] = [];

    const urlKeys: [string, string][] = [
      ["video_url", "video_url_text"],
      ["video_alt_url", "video_alt_url_text"],
      ["video_alt_url2", "video_alt_url2_text"],
      ["video_alt_url3", "video_alt_url3_text"],
    ];

    for (const [urlKey, labelKey] of urlKeys) {
      const rawUrl = new RegExp(`${urlKey}\\s*:\\s*['"]([^'"]+)['"]`)
        .exec(html)?.[1]
        ?.trim();
      if (!rawUrl || rawUrl.includes("spicy-box.mp4")) continue;
      const label =
        new RegExp(`${labelKey}\\s*:\\s*['"]([^'"]+)['"]`)
          .exec(html)?.[1]
          ?.trim() || "HD";
      const unlocked = rawUrl.startsWith("function/0/")
        ? kvsDecryptUrl(rawUrl, licenseCode)
        : rawUrl;
      const finalUrl = absUrl(unlocked.replace(/\\\//g, "/"), BASE_URL);
      if (!finalUrl) continue;
      streams.push({
        server: `XXXTube (${label})`,
        link: finalUrl,
        type: inferStreamType(finalUrl),
        quality: inferQuality(label || finalUrl),
        headers,
      });
    }

    const getFileRe = /(https?:\/\/[^'"\s>]+?\/get_file\/[^'"\s>]+|\/get_file\/[^'"\s>]+)/gi;
    let m: RegExpExecArray | null;
    while ((m = getFileRe.exec(html)) !== null) {
      const raw = m[1].replace(/\\+$/, "");
      if (!raw || raw.includes("spicy-box.mp4")) continue;
      const unlocked = raw.startsWith("function/0/")
        ? kvsDecryptUrl(raw, licenseCode)
        : raw;
      const finalUrl = absUrl(unlocked, BASE_URL);
      if (!finalUrl) continue;
      const label = finalUrl.includes("paid.mp4")
        ? "Full HD"
        : /trailer|preview/i.test(finalUrl)
          ? "Preview"
          : "Stream";
      streams.push({
        server: `XXXTube - ${label}`,
        link: finalUrl,
        type: inferStreamType(finalUrl),
        quality: label === "Full HD" ? "720" : inferQuality(finalUrl),
        headers,
      });
    }

    $("video source[src], video[src]").each((_: number, el: any) => {
      const src = String($(el).attr("src") || "").trim();
      if (!src || src.includes("spicy-box.mp4")) return;
      const finalUrl = absUrl(src, BASE_URL);
      if (!finalUrl) return;
      streams.push({
        server: "XXXTube Direct",
        link: finalUrl,
        type: inferStreamType(finalUrl),
        quality: inferQuality(finalUrl),
        headers,
      });
    });

    return dedupeCxxxStreams(streams);
  } catch (err) {
    handleCxxxStreamError("XXXTube", err);
  }
};
