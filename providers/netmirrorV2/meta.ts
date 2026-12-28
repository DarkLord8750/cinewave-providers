import { getMeta as getAutoEmbedMeta } from "../autoEmbed/meta";
import { throwProviderError } from "../providerErrors";
import { Info, Link, ProviderContext } from "../types";
import {
  extractPostTitle,
  fetchNewTvJson,
  getCardPosterUrl,
  getDetailBackdropUrl,
  getEpisodeImageUrl,
  makeEpisodeLink,
  makeMovieLink,
  makeSeasonLink,
  parseNewTvLink,
  resolveTemplateUrl,
} from "./newtv";

function parseSeasonNumber(label: string, index: number): number {
  const cleaned = String(label || "").replace(/\(\s*\d+\s*EP\s*\)/i, "");
  const match = /(\d+)/.exec(cleaned);
  if (!match) return index + 1;
  const parsed = parseInt(match[1], 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : index + 1;
}

export const getMeta = async function ({
  link,
  providerContext,
}: {
  link: string;
  providerContext: ProviderContext;
}): Promise<Info> {
  const parsed = parseNewTvLink(link);
  if (!parsed) {
    return getAutoEmbedMeta({ link, providerContext });
  }

  try {
    const data = await fetchNewTvJson(
      "post.php",
      parsed.ott,
      { id: parsed.id },
      providerContext,
    );
    if (!data || data.error) {
      throw new Error("NetMirror NewTV returned empty metadata.");
    }

    const title = extractPostTitle(data) || `Title ${parsed.id}`;
    const synopsis = typeof data.desc === "string" ? data.desc.trim() : "";
    const morelikeTmpl =
      typeof data.morelike_poster === "string" ? data.morelike_poster : "";
    const epPosterTmpl =
      typeof data.ep_poster === "string" ? data.ep_poster : "";
    const posterFallback = getCardPosterUrl(parsed.ott, parsed.id, null);
    // Use vertical /poster/v/ JPEG for Netflix (morelike_poster /poster/341/ returns non-standard image/jpg).
    const poster =
      parsed.ott === "nf"
        ? posterFallback
        : morelikeTmpl
          ? resolveTemplateUrl(morelikeTmpl, parsed.id, posterFallback)
          : posterFallback;
    const background = getDetailBackdropUrl(parsed.ott, parsed.id, data);
    const isMovie = data.type === "m";
    const mainId = String(data.main_id || parsed.id).trim();
    const yearNum = parseInt(String(data.year || ""), 10);
    const ratingText = typeof data.ua === "string" ? data.ua.trim() : "";
    const tags =
      Number.isFinite(yearNum) && yearNum > 1900 && yearNum < 2100
        ? [String(yearNum)]
        : undefined;
    const cast: string[] = [];
    if (Array.isArray(data.moredetails)) {
      for (const md of data.moredetails) {
        if (String(md?.k || "").trim().toLowerCase() !== "cast") continue;
        String(md?.v || "")
          .split(",")
          .map((n) => n.trim())
          .filter(Boolean)
          .forEach((n) => cast.push(n));
        break;
      }
    }

    const linkList: Link[] = [];

    if (isMovie) {
      linkList.push({
        title: "Movie",
        quality: typeof data.hdsd === "string" ? data.hdsd : undefined,
        directLinks: [
          {
            title: "Play",
            link: makeMovieLink(parsed.ott, mainId),
            type: "movie",
          },
        ],
      });
    } else if (Array.isArray(data.season) && data.season.length > 0) {
      data.season.forEach((season: any, index: number) => {
        const sid = season?.id ? String(season.id).trim() : "";
        if (!sid) return;
        const label = String(season.s || `Season ${index + 1}`).trim();
        const seasonNumber = parseSeasonNumber(label, index);
        linkList.push({
          title: label,
          seasonNumber,
          episodesLink: makeSeasonLink(parsed.ott, sid, seasonNumber, title),
        });
      });
    } else if (Array.isArray(data.episodes) && data.episodes.length > 0) {
      const directLinks = data.episodes
        .filter((ep: any) => ep && ep.id)
        .map((ep: any, idx: number) => {
          const epId = String(ep.id).trim();
          const epNum = parseInt(String(ep.ep || idx + 1), 10) || idx + 1;
          const epTitle = ep.t ? `Episode ${epNum}: ${ep.t}` : `Episode ${epNum}`;
          const epImage = getEpisodeImageUrl(parsed.ott, epId, epPosterTmpl);
          return {
            title: epTitle,
            seasonNumber: 1,
            episodeNumber: epNum,
            link: makeEpisodeLink(parsed.ott, epId, 1, epNum),
            ...(epImage ? { image: epImage } : {}),
            type: "series" as const,
          };
        });
      if (directLinks.length > 0) {
        linkList.push({
          title: "Season 1",
          seasonNumber: 1,
          directLinks,
        });
      }
    }

    return {
      title,
      synopsis,
      image: background || poster,
      ...(poster ? { poster } : {}),
      imdbId: "",
      type: isMovie ? "movie" : "series",
      ...(tags ? { tags } : {}),
      ...(cast.length > 0 ? { cast } : {}),
      ...(ratingText ? { rating: ratingText } : {}),
      linkList,
    };
  } catch (err) {
    throwProviderError("NetmirrorV2", "meta", err);
  }
};
