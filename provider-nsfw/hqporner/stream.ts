import {
  CXXX_UA,
  cxxxGet,
  cxxxGetHtml,
  dedupeCxxxStreams,
  extractDirectMediaFromText,
  inferQuality,
} from "../cxxxCommon";
import { resolveCxxxEmbed } from "../extractors/cxxxEmbeds";
import { throwProviderError } from "../../providers/providerErrors";
import { ProviderContext, Stream } from "../../providers/types";

const BASE = "https://hqporner.com";
const PROVIDER = "HQPorner";

function extractMydaddyStreams(html: string): Stream[] {
  const streams: Stream[] = [];
  const doPlIdx = html.indexOf("do_pl()");
  if (doPlIdx !== -1) {
    const scriptSlice = html.slice(Math.max(0, doPlIdx - 4000), doPlIdx + 4000);
    const replaceMatch = /replaceAll\s*\([^,]+,\s*([^)]+)\)/.exec(scriptSlice);
    if (replaceMatch) {
      const parts = replaceMatch[1].split("+").map((p) => p.trim().replace(/^["']|["']$/g, ""));
      if (parts.length >= 3) {
        const varRe = (name: string) =>
          new RegExp(`${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*=\\s*["']([^"']+)["']`);
        const first = (varRe(parts[0]).exec(scriptSlice)?.[1] || "")
          .replace(/^\/\//, "")
          .replace(/\/+$/, "");
        const third = varRe(parts[2]).exec(scriptSlice)?.[1] || "";
        if (first && third) {
          const baseUrl = `https://${first}/pubs/${third}`;
          const titleRe = /title=\\?["'](\d+p|4K)/gi;
          let m: RegExpExecArray | null;
          while ((m = titleRe.exec(html)) !== null) {
            const rawQ = m[1].toUpperCase();
            const q = rawQ === "4K" ? "2160" : rawQ.replace(/P$/i, "");
            streams.push({
              server: `Mydaddy (${q}p)`,
              link: `${baseUrl}/${q}.mp4`,
              type: "mp4",
              quality: q,
              headers: { "User-Agent": CXXX_UA },
            });
          }
        }
      }
    }
  }
  return dedupeCxxxStreams(streams);
}

export const getStream = async function ({
  link,
  signal,
  providerContext,
}: {
  link: string;
  type: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
  isDownload?: boolean;
}): Promise<Stream[]> {
  try {
    const html = await cxxxGetHtml(providerContext, link, { referer: `${BASE}/`, signal });
    const altMatch = /url:\s*['"]\/blocks\/altplayer\.php\?i=\/\/([^'"]+)['"]/i.exec(html);
    if (altMatch) {
      const embedUrl = `https://${altMatch[1]}`;
      const res = await cxxxGet(providerContext, embedUrl, { referer: link, signal });
      if (res.status >= 200 && res.status < 400 && res.text) {
        const mydaddy = extractMydaddyStreams(res.text);
        if (mydaddy.length > 0) return mydaddy;
        const generic = extractDirectMediaFromText(res.text, res.url || embedUrl, PROVIDER, embedUrl);
        if (generic.length > 0) return generic;
      }
      const viaHelper = await resolveCxxxEmbed(embedUrl, providerContext, link, signal, PROVIDER);
      if (viaHelper.length > 0) return viaHelper;
    }

    const fallback = extractDirectMediaFromText(html, link, PROVIDER, `${BASE}/`);
    return fallback.map((s) => ({ ...s, quality: s.quality || inferQuality(s.link) }));
  } catch (err) {
    throwProviderError(PROVIDER, "getStream", err);
  }
};
