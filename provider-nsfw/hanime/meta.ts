import {
  CXXX_UA,
  cleanText,
  cxxxGet,
  isCloudflareBlock,
  parseJsonSafe,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Info, ProviderContext } from "../../providers/types";

const BASE_URL = "https://hanime.tv";

function makeSignature(): string {
  const hex = "0123456789abcdef";
  let out = "";
  for (let i = 0; i < 64; i++) {
    out += hex[Math.floor(Math.random() * 16)];
  }
  return out;
}

function extractId(url: string): string {
  const m = /[?&]id=([^&#]+)/.exec(url);
  if (m?.[1]) return decodeURIComponent(m[1]);
  const slugMatch = /\/videos\/hentai\/([^/?#]+)/.exec(url);
  if (slugMatch?.[1]) return decodeURIComponent(slugMatch[1]);
  return url.trim();
}

function extractTitleParam(url: string): string {
  const m = /[?&]title=([^&#]+)/.exec(url);
  if (!m?.[1]) return "";
  try {
    return decodeURIComponent(m[1].replace(/\+/g, " "));
  } catch {
    return m[1];
  }
}

async function fetchVideoJson(
  providerContext: ProviderContext,
  id: string,
  signal?: AbortSignal,
): Promise<any> {
  const apiUrl = `${BASE_URL}/api/v8/video?id=${encodeURIComponent(id)}`;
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
    if (parsed && (parsed.hentai_video || parsed.videos_manifest)) {
      return parsed;
    }
  }
  if (sawCf) {
    throw new Error("Cloudflare verification required for hanime.tv.");
  }
  throw new Error(`Failed to fetch Hanime metadata for id=${id}`);
}

export async function getMeta({
  link,
  signal,
  providerContext,
}: {
  link: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Info> {
  try {
    const id = extractId(link);
    const data = await fetchVideoJson(providerContext, id, signal);
    const video = data?.hentai_video || {};
    const title = cleanText(extractTitleParam(link) || video.name || id);
    const synopsis = cleanText(String(video.description || "").replace(/<\/?p>/gi, " ")) || title;
    const image = String(video.cover_url || video.poster_url || "");
    const poster = String(video.poster_url || image);
    const tags: string[] = Array.isArray(data?.hentai_tags)
      ? data.hentai_tags
          .map((t: any) => cleanText(t?.text))
          .filter(Boolean)
      : [];

    const franchise: any[] = Array.isArray(data?.hentai_franchise_hentai_videos)
      ? data.hentai_franchise_hentai_videos
      : [];

    const directLinks =
      franchise.length > 0
        ? franchise.map((ep: any, idx: number) => ({
            episodeNumber: idx + 1,
            title: cleanText(ep?.name || `Episode ${idx + 1}`),
            link: `${BASE_URL}/api/v8/video?id=${ep.id}`,
            type: "series" as const,
            ...(ep?.poster_url ? { image: String(ep.poster_url) } : {}),
          }))
        : [
            {
              title: "Play",
              link: `${BASE_URL}/api/v8/video?id=${id}`,
              type: "movie" as const,
            },
          ];

    return {
      title,
      synopsis,
      image,
      ...(poster ? { poster } : {}),
      imdbId: "",
      type: franchise.length > 1 ? "series" : "movie",
      isAnime: true,
      ...(tags.length > 0 ? { tags: tags.slice(0, 15) } : {}),
      webUrl: link,
      linkList: [
        {
          title: franchise.length > 1 ? "Episodes" : "Watch",
          directLinks,
        },
      ],
    };
  } catch (err) {
    throwProviderError("Hanime", "meta", err);
  }
}
