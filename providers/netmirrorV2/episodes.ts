import { throwProviderError } from "../providerErrors";
import { EpisodeLink, ProviderContext } from "../types";
import {
  fetchNewTvJson,
  getEpisodeImageUrl,
  makeEpisodeLink,
  parseNewTvLink,
} from "./newtv";

export const getEpisodes = async function ({
  url,
  providerContext,
}: {
  url: string;
  providerContext: ProviderContext;
}): Promise<EpisodeLink[]> {
  const parsed = parseNewTvLink(url);
  if (!parsed) return [];

  try {
    const seasonNumber = parsed.seasonNumber ?? 1;
    const episodes: EpisodeLink[] = [];
    const seen = new Set<string>();

    for (let page = 1; page <= 40; page++) {
      const data = await fetchNewTvJson(
        "episodes.php",
        parsed.ott,
        { id: parsed.id, page },
        providerContext,
      );
      if (!data || !Array.isArray(data.episodes) || data.episodes.length === 0) {
        break;
      }

      for (const item of data.episodes) {
        if (!item || !item.id) continue;
        const epId = String(item.id).trim();
        if (!epId || seen.has(epId)) continue;
        seen.add(epId);

        const epNum = parseInt(String(item.ep || ""), 10);
        const validEp =
          Number.isFinite(epNum) && epNum >= 1 ? epNum : episodes.length + 1;
        const rawTitle = typeof item.t === "string" ? item.t.trim() : "";
        const title = rawTitle ? `Episode ${validEp}: ${rawTitle}` : `Episode ${validEp}`;
        const desc =
          typeof item.ep_desc === "string" && item.ep_desc.trim()
            ? item.ep_desc.trim()
            : undefined;
        const image = getEpisodeImageUrl(parsed.ott, epId);

        episodes.push({
          title,
          seasonNumber,
          episodeNumber: validEp,
          link: makeEpisodeLink(parsed.ott, epId, seasonNumber, validEp),
          ...(image ? { image } : {}),
          ...(desc ? { description: desc } : {}),
        });
      }

      const nextShow = Number(data.nextPageShow) === 1;
      const nextPage = Number(data.nextPage);
      if (!nextShow || !(nextPage > page)) break;
    }

    return episodes;
  } catch (err) {
    throwProviderError("NetmirrorV2", "episodes", err);
  }
};
