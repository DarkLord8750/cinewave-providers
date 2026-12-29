import {
  CXXX_UA,
  cxxxGet,
  cxxxGetHtml,
  dedupeCxxxStreams,
  handleCxxxStreamError,
} from "../cxxxCommon";
import type { ProviderContext, Stream } from "../../providers/types";

const BASE_URL = "https://xnhau.im";
const STORAGE_URL = "https://xnhaustorage.com";

function findJsObjectBody(html: string, varName: string): string {
  const marker = `var ${varName} = {`;
  const start = html.indexOf(marker);
  if (start === -1) return "";
  const bodyStart = start + marker.length;
  const endSemi = html.indexOf("};", bodyStart);
  const endBrace = html.indexOf("}", bodyStart);
  const end =
    endSemi !== -1 && (endBrace === -1 || endSemi < endBrace)
      ? endSemi
      : endBrace;
  return end !== -1 ? html.slice(bodyStart, end) : "";
}

function extractJsVar(block: string, key: string): string {
  if (!block) return "";
  const re = new RegExp(`['"]?${key}['"]?\\s*:\\s*['"]?([^'",]+)['"]?`);
  const m = re.exec(block);
  return m?.[1] ? m[1].trim() : "";
}

async function checkUrlExists(
  providerContext: ProviderContext,
  url: string,
  signal?: AbortSignal,
): Promise<boolean> {
  try {
    const res = await cxxxGet(providerContext, url, {
      referer: `${BASE_URL}/`,
      headers: { Range: "bytes=0-0" },
      signal,
    });
    return res.status >= 200 && res.status < 300;
  } catch {
    return false;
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
  providerContext: ProviderContext;
}): Promise<Stream[]> => {
  try {
    const html = await cxxxGetHtml(providerContext, link, {
      referer: `${BASE_URL}/`,
      signal,
    });
    const $ = providerContext.cheerio.load(html);
    const pageContext = findJsObjectBody(html, "pageContext");
    const videoId =
      extractJsVar(pageContext, "videoId") ||
      (/\/video\/([^/?#]+)/i.exec(link)?.[1] || "");
    const posterUrl = String(
      $('meta[property="og:image"]').attr("content") || "",
    );
    const group = /\/videos_screenshots\/(\d+)\//i.exec(posterUrl)?.[1] || "";

    if (!videoId || !group) return [];

    const candidates: [string, string][] = [
      ["1080", "_1080p"],
      ["720", "_720p"],
      ["480", ""],
    ];

    const checks = await Promise.all(
      candidates.map(async ([quality, suffix]) => {
        const url = `${STORAGE_URL}/${group}/${videoId}/${videoId}${suffix}.mp4`;
        const ok = await checkUrlExists(providerContext, url, signal);
        return { quality, url, ok };
      }),
    );

    const streams: Stream[] = checks
      .filter((c) => c.ok)
      .map((c) => ({
        server: `Xnhau (${c.quality}p)`,
        link: c.url,
        type: "mp4",
        quality: c.quality,
        headers: {
          "User-Agent": CXXX_UA,
          Referer: `${BASE_URL}/`,
        },
      }));

    if (streams.length === 0) {
      streams.push({
        server: "Xnhau (480p)",
        link: `${STORAGE_URL}/${group}/${videoId}/${videoId}.mp4`,
        type: "mp4",
        quality: "480",
        headers: {
          "User-Agent": CXXX_UA,
          Referer: `${BASE_URL}/`,
        },
      });
    }

    return dedupeCxxxStreams(streams);
  } catch (err) {
    handleCxxxStreamError("Xnhau", err);
  }
};
