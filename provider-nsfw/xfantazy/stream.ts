import {
  CXXX_UA,
  cxxxGet,
  dedupeCxxxStreams,
  handleCxxxStreamError,
  inferQuality,
  inferStreamType,
  isCloudflareBlock,
  parseJsonSafe,
} from "../cxxxCommon";
import type { ProviderContext, Stream } from "../../providers/types";

const BASE_URL = "https://xfantazy.com";
const API_BASE = "https://api.xfantazy.com";

interface XfSource {
  src?: string;
  label?: string;
  type?: string;
  blocked?: boolean;
}

function extractVideoId(data: string): string {
  if (/^[0-9a-f]{24}$/i.test(data.trim())) return data.trim();
  const m = /\/video\/([0-9a-f]{24})/i.exec(data);
  return m?.[1] || "";
}

function buildCookieHeader(rawSetCookie: string | undefined): string {
  if (!rawSetCookie) return "";
  const pairs: string[] = [];
  const tokenMatch = /k2sAccessToken=[^;,\s]+/i.exec(rawSetCookie);
  if (tokenMatch) pairs.push(tokenMatch[0]);
  return pairs.join("; ");
}

async function resolveIdFromPage(
  data: string,
  providerContext: ProviderContext,
  signal?: AbortSignal,
): Promise<string> {
  const url = /^https?:\/\//i.test(data)
    ? data
    : `${BASE_URL}/${data.replace(/^\/+/, "")}`;
  const res = await cxxxGet(providerContext, url, {
    referer: `${BASE_URL}/`,
    signal,
  });
  if (isCloudflareBlock(res.status, res.text)) {
    throw new Error("Cloudflare verification required for this source.");
  }
  const body = (res.text || "").replace(/\\"/g, '"');
  const idx = body.indexOf('"videoInfo"');
  const scope = idx >= 0 ? body.slice(idx) : body;
  const m = /"id"\s*:\s*"([0-9a-f]{24})"/i.exec(scope);
  return m?.[1] || "";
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
    const id =
      extractVideoId(link) ||
      (await resolveIdFromPage(link, providerContext, signal));
    if (!id) return [];

    const apiHeaders: Record<string, string> = {
      "User-Agent": CXXX_UA,
      Accept: "*/*",
      Origin: BASE_URL,
      Referer: `${BASE_URL}/`,
    };

    const tokenRes = await cxxxGet(
      providerContext,
      `${API_BASE}/pub/client-token`,
      { referer: `${BASE_URL}/`, headers: apiHeaders, signal },
    );
    const cookie = buildCookieHeader(tokenRes.headers["set-cookie"]);

    const sourcesRes = await cxxxGet(
      providerContext,
      `${API_BASE}/pub/video-sources/${id}`,
      {
        referer: `${BASE_URL}/`,
        headers: apiHeaders,
        ...(cookie ? { cookie } : {}),
        signal,
      },
    );
    if (isCloudflareBlock(sourcesRes.status, sourcesRes.text)) {
      throw new Error("Cloudflare verification required for this source.");
    }
    const json = parseJsonSafe<{ sources?: XfSource[] }>(
      sourcesRes.data ?? sourcesRes.text,
    );
    const list = Array.isArray(json?.sources) ? json.sources : [];
    const streams: Stream[] = [];
    for (const s of list) {
      if (s?.blocked) continue;
      const src = String(s?.src || "").trim();
      if (!/^https?:\/\//i.test(src)) continue;
      const label = String(s?.label || "360p").trim();
      streams.push({
        server: `XFantazy (${label})`,
        link: src,
        type: inferStreamType(src, s?.type?.includes("mpegurl") ? "m3u8" : "mp4"),
        quality: inferQuality(label),
        headers: {
          "User-Agent": CXXX_UA,
          Referer: `${BASE_URL}/`,
        },
      });
    }
    return dedupeCxxxStreams(streams);
  } catch (err) {
    handleCxxxStreamError("XFantazy", err);
  }
};
