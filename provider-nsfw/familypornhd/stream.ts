import {
  CXXX_UA,
  absUrl,
  cxxxGet,
  cxxxGetHtml,
  cxxxPost,
  dedupeCxxxStreams,
} from "../cxxxCommon";
import { resolveCxxxEmbeds } from "../extractors/cxxxEmbeds";
import { throwProviderError } from "../../providers/providerErrors";
import { ProviderContext, ProviderType, Stream } from "../../providers/types";

const BASE_URL = "https://familypornhd.com";
const PROVIDER_NAME = "FamilyPornHD";

function buildCookieHeader(setCookie: string): string {
  if (!setCookie) return "";
  return setCookie
    .split(/,(?=\s*[^;=,\s]+=)/)
    .map((part) => part.split(";")[0].trim())
    .filter(Boolean)
    .join("; ");
}

async function resolveFirePlayer(
  host: string,
  hash: string,
  pageRef: string,
  providerContext: ProviderContext,
  signal?: AbortSignal,
): Promise<Stream | null> {
  try {
    const embedUrl = `https://${host}/video/${hash}`;
    const prime = await cxxxGet(providerContext, embedUrl, {
      referer: pageRef,
      signal,
    });
    const cookie = buildCookieHeader(prime.headers["set-cookie"] || "");
    const body = `hash=${encodeURIComponent(hash)}&r=${encodeURIComponent(`${BASE_URL}/`)}`;
    const res = await cxxxPost(
      providerContext,
      `https://${host}/player/index.php?data=${encodeURIComponent(hash)}&do=getVideo`,
      body,
      {
        referer: embedUrl,
        cookie,
        signal,
        headers: {
          Origin: `https://${host}`,
          "X-Requested-With": "XMLHttpRequest",
          Accept: "*/*",
          "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        },
      },
    );
    const match =
      /"securedLink"\s*:\s*"([^"]+)"/.exec(res.text) ||
      /"(?:videoSource|file)"\s*:\s*"([^"]+\.m3u8[^"]*)"/.exec(res.text);
    const raw = match ? match[1].replace(/\\\//g, "/") : "";
    if (!/^https?:\/\//i.test(raw)) return null;
    return {
      server: PROVIDER_NAME,
      link: raw,
      type: raw.includes(".mp4") && !raw.includes(".m3u8") ? "mp4" : "m3u8",
      quality: "auto",
      headers: {
        Referer: `https://${host}/`,
        Origin: `https://${host}`,
        "User-Agent": CXXX_UA,
      },
    };
  } catch {
    return null;
  }
}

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
    const streams: Stream[] = [];
    const seen = new Set<string>();
    const embedRe =
      /https?:(?:\\?\/){2}([a-z0-9.-]+)(?:\\?\/)(?:video|embed|v|e)(?:\\?\/)([A-Za-z0-9]{16,})/gi;
    const tasks: Array<{ host: string; hash: string }> = [];
    let m: RegExpExecArray | null;
    while ((m = embedRe.exec(html)) !== null) {
      const host = m[1].toLowerCase();
      const hash = m[2];
      if (host.includes("familypornhd")) continue;
      const key = `${host}/${hash}`;
      if (seen.has(key)) continue;
      seen.add(key);
      tasks.push({ host, hash });
    }

    const resolved = await Promise.all(
      tasks.slice(0, 6).map((t) =>
        resolveFirePlayer(t.host, t.hash, link, providerContext, signal),
      ),
    );
    for (const s of resolved) {
      if (s) streams.push(s);
    }
    if (streams.length > 0) return dedupeCxxxStreams(streams);

    const iframes: string[] = [];
    const iframeRe = /<iframe[^>]+src=["']([^"']+)["']/gi;
    while ((m = iframeRe.exec(html)) !== null) {
      const src = absUrl(m[1].replace(/&amp;/g, "&"), link);
      if (src && !src.includes("familypornhd")) iframes.push(src);
    }
    if (iframes.length > 0) {
      return await resolveCxxxEmbeds(iframes, providerContext, `${BASE_URL}/`, signal);
    }
    return [];
  } catch (err) {
    throwProviderError(PROVIDER_NAME, "getStream", err);
  }
};
