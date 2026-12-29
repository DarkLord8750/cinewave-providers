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
import { ProviderContext, Stream } from "../../providers/types";

const BASE_URL = "https://hanime.tv";

function makeSignature(): string {
  const hex = "0123456789abcdef";
  let out = "";
  for (let i = 0; i < 64; i++) {
    out += hex[Math.floor(Math.random() * 16)];
  }
  return out;
}

function extractId(raw: string): string {
  const m = /[?&]id=([^&#]+)/.exec(raw);
  if (m?.[1]) return decodeURIComponent(m[1]);
  const slugMatch = /\/videos\/hentai\/([^/?#]+)/.exec(raw);
  if (slugMatch?.[1]) return decodeURIComponent(slugMatch[1]);
  return raw.trim();
}

export async function getStream({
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
    const id = extractId(link);
    const apiUrl = `${BASE_URL}/api/v8/video?id=${encodeURIComponent(id)}`;
    let data: any = null;
    let sawCf = false;

    for (let attempt = 0; attempt < 2; attempt++) {
      const res = await cxxxGet(providerContext, apiUrl, {
        referer: `${BASE_URL}/`,
        signal,
        headers: {
          "X-Signature-Version": "web2",
          "X-Signature": makeSignature(),
          "User-Agent": CXXX_UA,
          Accept: "application/json, text/plain, */*",
          Origin: BASE_URL,
        },
      });
      if (isCloudflareBlock(res.status, res.text)) {
        sawCf = true;
        continue;
      }
      const parsed = parseJsonSafe<any>(res.data ?? res.text);
      if (parsed?.videos_manifest) {
        data = parsed;
        break;
      }
    }

    if (!data) {
      if (sawCf) {
        throw new Error("Cloudflare verification required for hanime.tv.");
      }
      return [];
    }

    const servers: any[] = Array.isArray(data?.videos_manifest?.servers)
      ? data.videos_manifest.servers
      : [];
    const streams: Stream[] = [];
    const headers = {
      "User-Agent": CXXX_UA,
      Origin: BASE_URL,
      Referer: `${BASE_URL}/`,
    };

    for (const srv of servers) {
      const srvName = String(srv?.name || "Server").trim();
      const srvStreams: any[] = Array.isArray(srv?.streams) ? srv.streams : [];
      for (const s of srvStreams) {
        const url = String(s?.url || "").trim();
        if (!/^https?:\/\//i.test(url)) continue;
        const sizeLabel = s?.filesize_mbs ? ` - ${s.filesize_mbs}mb` : "";
        const quality = inferQuality(String(s?.height || url));
        streams.push({
          server: `Hanime - ${srvName}${sizeLabel}`,
          link: url,
          type: inferStreamType(url, "m3u8"),
          quality,
          headers,
        });
      }
    }

    return dedupeCxxxStreams(streams);
  } catch (err) {
    handleCxxxStreamError("Hanime", err);
  }
}
