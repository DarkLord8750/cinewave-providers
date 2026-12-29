import {
  CXXX_UA,
  absUrl,
  cxxxPost,
  dedupeCxxxStreams,
  extractDirectMediaFromText,
  handleCxxxStreamError,
  inferQuality,
  inferStreamType,
  isCloudflareBlock,
  parseJsonSafe,
} from "../cxxxCommon";
import type { ProviderContext, Stream } from "../../providers/types";

const BASE_URL = "https://vlxx.sex";

interface VlxxSource {
  file?: string;
  type?: string;
  label?: string;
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
    const parts = link.split(/[?#]/)[0].split("/").filter(Boolean);
    const id = parts[parts.length - 1] || "";
    if (!id) return [];

    const res = await cxxxPost(
      providerContext,
      `${BASE_URL}/ajax.php`,
      `vlxx_server=1&id=${encodeURIComponent(id)}&server=1`,
      {
        referer: `${BASE_URL}/`,
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        signal,
      },
    );
    if (isCloudflareBlock(res.status, res.text)) {
      throw new Error("Cloudflare verification required for this source.");
    }
    const text = res.text || "";
    const streams: Stream[] = [];

    const keyMatch = /sources\s*:\s*(\[[\s\S]*?\])/i.exec(
      text
        .replace(/\\r/g, "")
        .replace(/\\t/g, "")
        .replace(/\\n/g, "")
        .replace(/\\"/g, '"')
        .replace(/\\\\\\\//g, "/")
        .replace(/\\\//g, "/"),
    );
    if (keyMatch?.[1]) {
      const parsed = parseJsonSafe<VlxxSource[]>(keyMatch[1]);
      if (Array.isArray(parsed)) {
        for (const src of parsed) {
          const file = absUrl(src?.file, BASE_URL);
          if (!file) continue;
          const label = String(src?.label || "").trim();
          streams.push({
            server: label ? `Vlxx (${label})` : "Vlxx",
            link: file,
            type: inferStreamType(file, src?.type),
            quality: inferQuality(label || file),
            headers: {
              "User-Agent": CXXX_UA,
              Referer: link,
            },
          });
        }
      }
    }

    if (streams.length > 0) return dedupeCxxxStreams(streams);
    return extractDirectMediaFromText(text, link, "Vlxx", link);
  } catch (err) {
    handleCxxxStreamError("Vlxx", err);
  }
};
