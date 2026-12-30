import { attachHlsDownloadOptions } from "../hlsDownloadOptions";
import { throwProviderError } from "../providerErrors";
import { ProviderContext, Stream, TextTracks } from "../types";
import { getSearchPosts as getWebSearchPosts } from "../movieBoxWeb/posts";
import { getMeta as getWebMeta } from "../movieBoxWeb/meta";
import { getEpisodes as getWebEpisodes } from "../movieBoxWeb/episodes";
import { getStream as getWebStream } from "../movieBoxWeb/stream";
import {
  MBV2_API_BASE,
  MBV2_PLAY_UA,
  MBV2_WEB_UA,
  getWebPlayerSites,
  mbv2Get,
} from "./api";

interface StreamPayload {
  subjectId: string;
  title: string;
  season: number;
  episode: number;
  detailPath: string;
  dubs: { id: string; label: string }[];
}

function parseStreamLink(raw: string): StreamPayload | null {
  const s = String(raw || "").trim();
  if (!s) return null;
  if (s.startsWith("{")) {
    try {
      const obj = JSON.parse(s);
      const subjectId = String(obj.subjectId || "").trim();
      if (!subjectId) return null;
      const dubs =
        Array.isArray(obj.dubs) && obj.dubs.length > 0
          ? obj.dubs
              .filter((d: any) => d && d.id)
              .map((d: any) => ({ id: String(d.id), label: String(d.label || "Audio") }))
          : [{ id: subjectId, label: "Original" }];
      return {
        subjectId,
        title: String(obj.title || "").trim(),
        season: Number(obj.season) || 0,
        episode: Number(obj.episode) || 0,
        detailPath: String(obj.detailPath || ""),
        dubs,
      };
    } catch {
      return null;
    }
  }
  if (/^\d+$/.test(s)) {
    return {
      subjectId: s,
      title: "",
      season: 0,
      episode: 0,
      detailPath: "",
      dubs: [{ id: s, label: "Original" }],
    };
  }
  return null;
}

function inferStreamType(item: any, url: string): "m3u8" | "dash" | "mp4" | "mkv" {
  const fmt = String(item?.format || item?.codecName || "").toLowerCase();
  const path = url.split(/[?#]/)[0].toLowerCase();
  if (fmt.includes("dash") || path.endsWith(".mpd")) return "dash";
  if (fmt.includes("hls") || path.endsWith(".m3u8")) return "m3u8";
  if (path.endsWith(".mkv")) return "mkv";
  return "mp4";
}

function parseQuality(item: any, url: string): string {
  const raw = String(item?.resolutions || item?.resolution || item?.quality || url);
  const m = /\b(2160|1440|1080|720|540|480|360)p?\b/i.exec(raw);
  return m ? m[1] : "auto";
}

function mapCaptions(data: any): TextTracks | undefined {
  const raw = Array.isArray(data?.captions)
    ? data.captions
    : Array.isArray(data?.subtitles)
      ? data.subtitles
      : [];
  const subs: TextTracks = [];
  const seen = new Set<string>();
  for (const c of raw) {
    const uri = String(c?.url || c?.uri || "").trim();
    if (!/^https?:\/\//i.test(uri) || seen.has(uri)) continue;
    seen.add(uri);
    const title = String(c?.lanName || c?.lang || c?.label || "Subtitle").trim();
    const language = String(c?.lan || c?.language || "en").toLowerCase();
    const lower = uri.toLowerCase();
    subs.push({
      title,
      language,
      type: lower.includes(".vtt") ? "text/vtt" : "application/x-subrip",
      uri,
    });
  }
  return subs.length > 0 ? subs : undefined;
}

function isPlaceholderStream(item: any, url: string): boolean {
  if (url.includes("80da52722ee7de7a4303290af6783424.mp4")) return true;
  const dur = Number(item?.duration);
  const size = Number(item?.size);
  if (Number.isFinite(dur) && dur > 0 && dur <= 30 && Number.isFinite(size) && size > 0 && size <= 1500000) {
    return true;
  }
  return false;
}

function pushMediaItems(
  out: Stream[],
  seen: Set<string>,
  data: any,
  dubLabel: string,
  fromWeb: boolean,
  webSite?: string,
): void {
  const subs = mapCaptions(data);
  const buckets = [
    ...(Array.isArray(data?.streams) ? data.streams : []),
    ...(Array.isArray(data?.hls) ? data.hls : []),
    ...(Array.isArray(data?.dash) ? data.dash : []),
  ];
  for (const item of buckets) {
    const url = String(item?.url || item?.playUrl || "").trim();
    if (!/^https?:\/\//i.test(url) || seen.has(url)) continue;
    if (isPlaceholderStream(item, url)) continue;
    seen.add(url);
    const type = inferStreamType(item, url);
    const quality = parseQuality(item, url);
    const headers: Record<string, string> = {
      "User-Agent": fromWeb ? MBV2_WEB_UA : MBV2_PLAY_UA,
      ...(fromWeb && webSite ? { Referer: `${webSite}/` } : {}),
    };
    const signCookie =
      typeof item?.signCookie === "string" && item.signCookie.trim()
        ? item.signCookie.trim()
        : typeof data?.signCookie === "string" && data.signCookie.trim()
          ? data.signCookie.trim()
          : "";
    const signHeaderKey =
      typeof item?.signHeaderKey === "string" &&
      /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/.test(item.signHeaderKey)
        ? item.signHeaderKey
        : "";
    if (signCookie) {
      headers[signHeaderKey || "Cookie"] = signCookie;
    }
    const labelParts = ["MovieBox V2"];
    if (dubLabel) labelParts.push(dubLabel);
    if (quality !== "auto") labelParts.push(`${quality}p`);
    if (type !== "mp4") labelParts.push(type.toUpperCase());

    out.push({
      server: labelParts.join(" • "),
      link: url,
      type,
      quality,
      headers,
      ...(subs ? { subtitles: subs } : {}),
    });
  }
}

export const getStream = async function ({
  link,
  signal,
  isDownload,
  providerContext,
}: {
  link: string;
  type?: string;
  signal?: AbortSignal;
  isDownload?: boolean;
  providerContext: ProviderContext;
}): Promise<Stream[]> {
  try {
    const payload = parseStreamLink(link);
    if (!payload) return [];

    const streams: Stream[] = [];
    const seen = new Set<string>();

    // Primary: Mobile BFF play-info for every available audio dub (max 4 concurrent).
    const dubs = payload.dubs.slice(0, 4);
    await Promise.all(
      dubs.map(async (dub) => {
        try {
          const url = `${MBV2_API_BASE}/wefeed-mobile-bff/subject-api/play-info?subjectId=${encodeURIComponent(dub.id)}&se=${payload.season}&ep=${payload.episode}`;
          const data = await mbv2Get(providerContext, url, {
            signal,
            playMode: true,
          });
          if (data) {
            pushMediaItems(streams, seen, data, dub.label, false);
          }
        } catch {
          // Continue with remaining dubs / web fallback.
        }
      }),
    );

    // Primary full-length fallback: reuse MovieBox Web Play V2 (encrypted H5 API with real detailPath slug)
    // whenever Mobile BFF only returns the 23s placeholder clip or empty streams.
    if (streams.length === 0 && payload.title) {
      try {
        const cleanQuery = payload.title
          .replace(/\[[^\]]*\]/g, "")
          .replace(/\s+/g, " ")
          .trim();
        const searchHits = await getWebSearchPosts({
          searchQuery: cleanQuery || payload.title,
          page: 1,
          providerValue: "movieBoxWeb",
          signal: signal as AbortSignal,
          providerContext,
        });
        const normTarget = cleanQuery.toLowerCase();
        const match =
          searchHits.find((h) => h.title.toLowerCase().includes(normTarget)) ||
          searchHits[0];
        if (match?.link) {
          const webMeta = await getWebMeta({
            link: match.link,
            providerContext,
          });
          let targetLink = "";
          let targetType = webMeta.type || "movie";
          if (payload.season > 0 && payload.episode > 0) {
            const seasonGroup =
              webMeta.linkList.find((g) => {
                const m = /season\s*(\d+)/i.exec(g.title || "");
                return m && Number(m[1]) === payload.season;
              }) || webMeta.linkList[0];
            if (seasonGroup?.episodesLink) {
              const eps = await getWebEpisodes({
                url: seasonGroup.episodesLink,
                providerContext,
              });
              const ep =
                eps.find((e) => {
                  const m = /episode\s*(\d+)|e(\d+)/i.exec(e.title || "");
                  return m && Number(m[1] || m[2]) === payload.episode;
                }) || eps[payload.episode - 1] || eps[0];
              targetLink = ep?.link || "";
              targetType = "series";
            } else if (seasonGroup?.directLinks?.length) {
              const dl =
                seasonGroup.directLinks[payload.episode - 1] ||
                seasonGroup.directLinks[0];
              targetLink = dl?.link || "";
              targetType = dl?.type || "series";
            }
          } else {
            const dl = webMeta.linkList[0]?.directLinks?.[0];
            targetLink = dl?.link || "";
            targetType = dl?.type || "movie";
          }
          if (targetLink) {
            const webStreams = await getWebStream({
              link: targetLink,
              type: targetType,
              signal: signal as AbortSignal,
              providerContext,
              isDownload,
            });
            for (const ws of webStreams) {
              if (!ws?.link || seen.has(ws.link)) continue;
              seen.add(ws.link);
              streams.push({
                ...ws,
                server: ws.server.startsWith("MovieBox")
                  ? ws.server
                  : `MovieBox V2 • ${ws.server}`,
              });
            }
          }
        }
      } catch {
        // Fall through to legacy H5 fallback below.
      }
    }

    // Fallback: Web H5 API if Mobile BFF returned no real streams.
    if (streams.length === 0) {
      const sites = await getWebPlayerSites(providerContext, signal);
      for (const site of sites) {
        try {
          const dp = payload.detailPath || "";
          const apiUrl = `${site}/wefeed-h5api-bff/subject/play?subjectId=${encodeURIComponent(payload.subjectId)}&se=${payload.season}&ep=${payload.episode}&detailPath=${encodeURIComponent(dp)}`;
          const res = await providerContext.axios.get(apiUrl, {
            headers: {
              "User-Agent": MBV2_WEB_UA,
              Accept: "application/json",
              Referer: `${site}/spa/videoPlayPage/movies/${dp || payload.subjectId}?id=${payload.subjectId}&type=/movie/detail&detailSe=${payload.season}&detailEp=${payload.episode}&lang=en`,
            },
            timeout: 8000,
            signal,
            validateStatus: () => true,
          });
          const body =
            typeof res?.data === "string"
              ? (() => {
                  try {
                    return JSON.parse(res.data);
                  } catch {
                    return null;
                  }
                })()
              : res?.data;
          const data = body?.data ?? body;
          if (data) {
            pushMediaItems(streams, seen, data, "", true, site);
            if (streams.length > 0) break;
          }
        } catch {
          // Try next web mirror.
        }
      }
    }

    const enriched = await attachHlsDownloadOptions(
      streams,
      providerContext.axios,
      signal,
    );
    enriched.sort((a, b) => {
      if (isDownload) {
        const aMp4 = a.type === "mp4" || a.type === "mkv" ? 1 : 0;
        const bMp4 = b.type === "mp4" || b.type === "mkv" ? 1 : 0;
        if (aMp4 !== bMp4) return bMp4 - aMp4;
      }
      const qa = parseInt(a.quality || "0", 10) || 0;
      const qb = parseInt(b.quality || "0", 10) || 0;
      return qb - qa;
    });

    return enriched;
  } catch (err) {
    throwProviderError("MovieBoxV2", "stream", err);
  }
};
