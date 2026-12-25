import {
  applyCinemetaMeta,
  CinemetaMeta,
  CinemetaVideo,
  enrichCinemetaEpisodes,
  formatEpisodeTitle,
  getCinemetaMeta,
} from "../getCinemetaMeta";
import { throwProviderError } from "../providerErrors";
import { enrichEpisodesWithSkipTimings } from "../theintrodb";
import { toValidEpisode, toValidSeason } from "../tracking";
import { EpisodeLink, Info, Link, ProviderContext } from "../types";
import { resolveBaseUrl } from "./posts";

interface PaPlayPayload {
  item?: {
    imdb_id?: string;
    tmdb_id?: number;
    title?: string;
    show_title?: string;
    overview?: string;
    poster?: string;
    landscape?: string;
    thumbnail?: string;
    categories?: string[];
    cast?: string[];
    vote_average?: number | string | null;
    release_date?: string | null;
    is_series?: boolean;
    season?: number;
    episode?: number;
    qualities?: Array<{ label?: string; slug?: string }>;
  };
  movie?: {
    title?: string;
    overview?: string;
    poster_url?: string;
    release_date?: string | null;
  };
}

/** Extracts public metadata from window.__PA_PLAY__ without reading gated stream fields. */
export function extractPublicPlayData(html: string): PaPlayPayload | null {
  const marker = "window.__PA_PLAY__";
  const markerIdx = html.indexOf(marker);
  if (markerIdx === -1) return null;

  const start = html.indexOf("{", markerIdx);
  if (start === -1) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < html.length; i++) {
    const ch = html[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }

    if (ch === '"') inString = true;
    else if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) {
        try {
          const parsed = JSON.parse(html.slice(start, i + 1));
          return parsed && typeof parsed === "object" ? (parsed as PaPlayPayload) : null;
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

function createStreamPayload(params: {
  title: string;
  imdbId: string;
  tmdbId?: string;
  type: "movie" | "series";
  year?: string;
  season?: number;
  episode?: number;
}): string {
  return JSON.stringify({
    title: params.title,
    imdbId: params.imdbId,
    tmdbId: params.tmdbId || "",
    type: params.type,
    ...(params.year ? { year: params.year } : {}),
    ...(params.season !== undefined ? { season: String(params.season) } : {}),
    ...(params.episode !== undefined ? { episode: String(params.episode) } : {}),
  });
}

function buildSeriesLinkList(
  imdbId: string,
  title: string,
  tmdbId: string | undefined,
  year: string | undefined,
  meta: CinemetaMeta | null,
): Link[] {
  const videos = Array.isArray(meta?.videos) ? meta.videos : [];
  if (videos.length === 0) return [];

  const seasons = new Map<number, CinemetaVideo[]>();
  for (const video of videos) {
    const season = toValidSeason(video.season);
    if (season === undefined) continue;
    if (!seasons.has(season)) seasons.set(season, []);
    seasons.get(season)!.push(video);
  }

  return Array.from(seasons.entries())
    .sort(([a], [b]) => {
      // Show numbered seasons (1, 2, ...) before Specials (Season 0)
      if (a === 0 && b !== 0) return 1;
      if (b === 0 && a !== 0) return -1;
      return a - b;
    })
    .map(([season, seasonVideos]) => {
      const sorted = seasonVideos
        .slice()
        .sort(
          (a, b) =>
            (toValidEpisode(a.episode ?? a.number) ?? 0) -
            (toValidEpisode(b.episode ?? b.number) ?? 0),
        );
      const episodes: EpisodeLink[] = sorted.map((video) => {
        const epNum = toValidEpisode(video.episode ?? video.number);
        const epTitle = epNum
          ? formatEpisodeTitle(epNum, video.name)
          : video.name || "Episode";
        return {
          seasonNumber: season,
          ...(epNum !== undefined ? { episodeNumber: epNum } : {}),
          title: epTitle,
          link: createStreamPayload({
            title,
            imdbId,
            tmdbId,
            type: "series",
            year,
            season,
            episode: epNum ?? 1,
          }),
          description: video.description || video.overview,
          image: video.thumbnail,
        };
      });

      const enriched = enrichCinemetaEpisodes(episodes, videos, season);
      return {
        seasonNumber: season,
        title: season === 0 ? "Specials" : `Season ${season}`,
        directLinks: enriched.map((ep) => ({ ...ep, type: "series" as const })),
      };
    });
}

export const getMeta = async function ({
  link,
  providerContext,
}: {
  link: string;
  providerContext: ProviderContext;
}): Promise<Info> {
  const { axios, commonHeaders } = providerContext;
  try {
    const baseUrl = await resolveBaseUrl();
    const targetUrl = /^https?:\/\//i.test(link)
      ? link
      : `${baseUrl}${link.startsWith("/") ? "" : "/"}${link}`;

    let playData: PaPlayPayload | null = null;
    try {
      const response = await axios.get(targetUrl, {
        headers: {
          ...commonHeaders,
          Referer: `${baseUrl}/`,
        },
        timeout: 12000,
      });
      if (typeof response.data === "string") {
        playData = extractPublicPlayData(response.data);
      }
    } catch {
      // Allow IMDb/Cinemeta metadata fallback if the page temporarily fails
    }

    const item = playData?.item;
    const imdbId =
      (typeof item?.imdb_id === "string" && /^tt\d+$/.test(item.imdb_id)
        ? item.imdb_id
        : "") ||
      targetUrl.match(/tt\d+/)?.[0] ||
      "";
    if (!imdbId) {
      throw new Error(`Missing IMDb ID in HDPlay4u link: ${targetUrl}`);
    }

    const isSeries = Boolean(item?.is_series) || /\/series\//i.test(targetUrl);
    const type: "movie" | "series" = isSeries ? "series" : "movie";
    const tmdbId =
      item?.tmdb_id && Number(item.tmdb_id) > 0
        ? String(item.tmdb_id)
        : undefined;

    const baseTitle =
      (isSeries ? item?.show_title : item?.title) ||
      item?.title ||
      playData?.movie?.title ||
      imdbId;
    const baseInfo: Info = {
      title: baseTitle,
      image: item?.landscape || item?.thumbnail || item?.poster || playData?.movie?.poster_url || "",
      poster: item?.poster || playData?.movie?.poster_url || undefined,
      synopsis: item?.overview || playData?.movie?.overview || "",
      imdbId,
      tmdbId,
      type,
      tags: Array.isArray(item?.categories) && item.categories.length > 0 ? item.categories : undefined,
      cast: Array.isArray(item?.cast) && item.cast.length > 0 ? item.cast : undefined,
      rating:
        item?.vote_average !== null && item?.vote_average !== undefined
          ? String(item.vote_average)
          : undefined,
      webUrl: targetUrl,
      linkList: [],
    };

    const cinemeta = await getCinemetaMeta(imdbId, type, providerContext);
    const merged = applyCinemetaMeta(baseInfo, cinemeta);
    const year = String(
      item?.release_date || playData?.movie?.release_date || cinemeta?.year || "",
    ).slice(0, 4) || undefined;

    if (type === "movie") {
      const quality = item?.qualities?.[0]?.label || undefined;
      merged.linkList = [
        {
          title: merged.title,
          ...(quality ? { quality } : {}),
          directLinks: [
            {
              title: "Watch Movie",
              link: createStreamPayload({
                title: merged.title,
                imdbId,
                tmdbId: merged.tmdbId ? String(merged.tmdbId) : tmdbId,
                type: "movie",
                year,
              }),
              type: "movie",
            },
          ],
        },
      ];
      return merged;
    }

    const linkList = buildSeriesLinkList(
      imdbId,
      merged.title,
      merged.tmdbId ? String(merged.tmdbId) : tmdbId,
      year,
      cinemeta,
    );

    if (linkList.length > 0) {
      // Best-effort skip timings on Season 1..N (bounded by cache & timeouts inside theintrodb)
      merged.linkList = await Promise.all(
        linkList.map(async (group) => {
          if (!group.directLinks || !group.seasonNumber || group.seasonNumber < 1) {
            return group;
          }
          const enriched = await enrichEpisodesWithSkipTimings(
            group.directLinks,
            imdbId,
            group.seasonNumber,
            providerContext,
          );
          return { ...group, directLinks: enriched };
        }),
      );
    } else {
      const fallbackSeason = toValidSeason(item?.season) ?? 1;
      const fallbackEpisode = toValidEpisode(item?.episode) ?? 1;
      merged.linkList = [
        {
          seasonNumber: fallbackSeason,
          title: `Season ${fallbackSeason}`,
          directLinks: [
            {
              seasonNumber: fallbackSeason,
              episodeNumber: fallbackEpisode,
              title: formatEpisodeTitle(fallbackEpisode),
              link: createStreamPayload({
                title: merged.title,
                imdbId,
                tmdbId: merged.tmdbId ? String(merged.tmdbId) : tmdbId,
                type: "series",
                year,
                season: fallbackSeason,
                episode: fallbackEpisode,
              }),
              type: "series",
            },
          ],
        },
      ];
    }

    return merged;
  } catch (err) {
    throwProviderError("HDPlay4u", "meta", err);
  }
};
