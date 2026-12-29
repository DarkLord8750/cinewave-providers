import type { Info, ProviderContext } from "../../providers/types";
import {
  DEFAULT_REQUEST_TIMEOUT_MS,
  getApiHeaders,
  safeJsonParse,
} from "../../providers/http";
import { throwProviderError } from "../../providers/providerErrors";
import {
  API_BASE,
  BASE_URL,
  type EpornerApiVideo,
  REQUEST_HEADERS,
  extractVideoId,
  normalizeUrl,
} from "./posts";

function parseKeywords(keywords: unknown): string[] {
  if (typeof keywords !== "string" || !keywords.trim()) return [];
  const raw = keywords.includes(",")
    ? keywords.split(",")
    : keywords.split(/\s+/);
  const unique = new Set<string>();
  for (const token of raw) {
    const clean = token.trim();
    if (clean.length > 1) unique.add(clean);
    if (unique.size >= 20) break;
  }
  return [...unique];
}

function buildInfo(
  canonicalUrl: string,
  title: string,
  image: string,
  synopsis: string,
  tags?: string[],
  rating?: string,
): Info {
  return {
    title,
    image,
    synopsis,
    imdbId: "",
    type: "movie",
    ...(tags && tags.length > 0 ? { tags } : {}),
    ...(rating ? { rating } : {}),
    webUrl: canonicalUrl,
    linkList: [
      {
        title: "Watch",
        directLinks: [
          {
            title: "Watch",
            link: canonicalUrl,
            type: "movie",
          },
        ],
      },
    ],
  };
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
    const { axios, cheerio } = providerContext;
    const normalizedLink = normalizeUrl(link) || link;
    const videoId = extractVideoId(normalizedLink);

    if (videoId) {
      try {
        const apiUrl = `${API_BASE}/video/id/?id=${encodeURIComponent(videoId)}&thumbsize=big&format=json`;
        const res = await axios.get<unknown>(apiUrl, {
          headers: getApiHeaders(providerContext, { Referer: `${BASE_URL}/` }),
          timeout: DEFAULT_REQUEST_TIMEOUT_MS,
          signal,
        });
        const video = safeJsonParse<EpornerApiVideo>(res?.data);
        if (video && typeof video.title === "string" && video.title.trim()) {
          const canonicalUrl = normalizeUrl(video.url || normalizedLink) || normalizedLink;
          const image = normalizeUrl(
            video.default_thumb?.src || video.thumbs?.[0]?.src || "",
          );
          const tags = parseKeywords(video.keywords);
          const rating =
            video.rate !== undefined && video.rate !== null && String(video.rate).trim()
              ? String(video.rate).trim()
              : undefined;
          const synopsis =
            tags.length > 0 ? tags.join(", ") : video.title.trim();

          return buildInfo(
            canonicalUrl,
            video.title.trim(),
            image,
            synopsis,
            tags,
            rating,
          );
        }
      } catch {
        // Fall back to scraping the video page metadata below.
      }
    }

    const { data } = await axios.get<string>(normalizedLink, {
      headers: REQUEST_HEADERS,
      timeout: DEFAULT_REQUEST_TIMEOUT_MS,
      signal,
    });
    const $ = cheerio.load(data || "");
    const meta = (property: string) =>
      $(`meta[property="${property}"]`).attr("content")?.trim() ||
      $(`meta[name="${property}"]`).attr("content")?.trim() ||
      "";

    const title =
      meta("og:title") || $("h1").first().text().trim() || "Eporner";
    const image = normalizeUrl(meta("og:image"));
    const synopsis = meta("og:description") || meta("description") || title;
    const tags = parseKeywords(meta("keywords"));

    return buildInfo(normalizedLink, title, image, synopsis, tags);
  } catch (err) {
    throwProviderError("Eporner", "meta", err);
  }
}
