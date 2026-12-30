import { throwProviderError } from "../providerErrors";
import { Info, Link, ProviderContext } from "../types";
import { MBV2_API_BASE, mbv2Get } from "./api";

function extractSubjectId(raw: string): string {
  const s = String(raw || "").trim();
  if (s.startsWith("mbv2|")) return s.split("|")[1] || "";
  const m = /subjectId=(\d+)/i.exec(s);
  if (m) return m[1];
  if (/^\d+$/.test(s)) return s;
  return "";
}

function makeStreamLink(
  subjectId: string,
  title: string,
  season: number,
  episode: number,
  detailPath: string,
  dubs: { id: string; label: string }[],
  selectedDubId?: string,
  vipLocked?: boolean,
): string {
  return JSON.stringify({
    provider: "movieBoxV2",
    subjectId,
    title,
    season,
    episode,
    detailPath,
    dubs,
    ...(selectedDubId ? { selectedDubId } : {}),
    ...(vipLocked ? { vipLocked: true } : {}),
  });
}

function orderDubsForSelection(
  dubs: { id: string; label: string }[],
  selectedId: string,
): { id: string; label: string }[] {
  const chosen = dubs.find((d) => d.id === selectedId);
  if (!chosen) return dubs;
  return [chosen, ...dubs.filter((d) => d.id !== selectedId)];
}

export const getMeta = async function ({
  link,
  providerContext,
}: {
  link: string;
  providerContext: ProviderContext;
}): Promise<Info> {
  try {
    const subjectId = extractSubjectId(link);
    if (!subjectId) {
      throw new Error("Invalid MovieBox V2 subjectId.");
    }

    const detail = await mbv2Get(
      providerContext,
      `${MBV2_API_BASE}/wefeed-mobile-bff/subject-api/get?subjectId=${encodeURIComponent(subjectId)}`,
      { playMode: true },
    );
    if (!detail || !detail.title) {
      throw new Error("MovieBox V2 returned empty title metadata.");
    }

    const title = String(detail.title).trim();
    const isSeries = Number(detail.subjectType) === 2;
    const poster = String(detail.cover?.url || "").trim();
    const image = String(detail.stills?.url || detail.preVideoCover?.url || poster).trim();
    const synopsis = String(detail.description || "").trim();
    const rating = detail.imdbRatingValue ? String(detail.imdbRatingValue) : undefined;
    const detailPath = String(detail.detailPath || "").trim();

    const tags: string[] = [];
    if (typeof detail.releaseDate === "string" && detail.releaseDate.length >= 4) {
      tags.push(detail.releaseDate.slice(0, 4));
    }
    if (typeof detail.genre === "string") {
      detail.genre
        .split(",")
        .map((g: string) => g.trim())
        .filter(Boolean)
        .forEach((g: string) => tags.push(g));
    }

    const cast = Array.isArray(detail.staffList)
      ? detail.staffList
          .map((s: any) => String(s?.name || "").trim())
          .filter(Boolean)
          .slice(0, 15)
      : undefined;

    const dubs: { id: string; label: string }[] = [];
    if (Array.isArray(detail.dubs)) {
      for (const dub of detail.dubs) {
        const dId = String(dub?.subjectId || "").trim();
        const label = String(dub?.lanName || dub?.lanCode || "Audio").trim();
        if (dId && !dubs.some((d) => d.id === dId)) {
          dubs.push({ id: dId, label });
        }
      }
    }
    if (dubs.length === 0) {
      dubs.push({ id: subjectId, label: "Original" });
    }

    const vipLocked = Number(detail.vipInfo?.requireMemberType) >= 1;
    const hasMultipleDubs = dubs.length > 1;
    const linkList: Link[] = [];

    if (!isSeries) {
      if (hasMultipleDubs) {
        for (const dub of dubs) {
          linkList.push({
            title: dub.label,
            directLinks: [
              {
                title: dub.label,
                link: makeStreamLink(
                  dub.id,
                  title,
                  0,
                  0,
                  detailPath,
                  orderDubsForSelection(dubs, dub.id),
                  dub.id,
                  vipLocked,
                ),
                type: "movie",
              },
            ],
          });
        }
      } else {
        const onlyDub = dubs[0];
        linkList.push({
          title: "Movie",
          directLinks: [
            {
              title: onlyDub?.label && onlyDub.label !== "Original" ? onlyDub.label : "Play",
              link: makeStreamLink(
                subjectId,
                title,
                0,
                0,
                detailPath,
                dubs,
                onlyDub?.id,
                vipLocked,
              ),
              type: "movie",
            },
          ],
        });
      }
    } else {
      const seasonData = await mbv2Get(
        providerContext,
        `${MBV2_API_BASE}/wefeed-mobile-bff/subject-api/season-info?subjectId=${encodeURIComponent(subjectId)}`,
        { playMode: true },
      );
      const seasons = Array.isArray(seasonData?.seasons)
        ? seasonData.seasons
        : [];
      const activeSeasons = seasons.filter((s: any) => (Number(s?.maxEp) || 0) > 0);
      const effectiveSeasons =
        activeSeasons.length > 0 ? activeSeasons : [{ se: 1, maxEp: 1 }];

      for (const season of effectiveSeasons) {
        const se = Number(season?.se) || 1;
        const maxEp = Math.max(1, Number(season?.maxEp) || 1);
        for (const dub of dubs) {
          const orderedDubs = orderDubsForSelection(dubs, dub.id);
          const directLinks = Array.from({ length: maxEp }, (_, idx) => {
            const ep = idx + 1;
            return {
              title: `Episode ${ep}`,
              seasonNumber: se,
              episodeNumber: ep,
              link: makeStreamLink(
                dub.id,
                title,
                se,
                ep,
                detailPath,
                orderedDubs,
                dub.id,
                vipLocked,
              ),
              type: "series" as const,
            };
          });
          linkList.push({
            title: hasMultipleDubs ? `Season ${se} • ${dub.label}` : `Season ${se}`,
            seasonNumber: se,
            directLinks,
          });
        }
      }
    }

    return {
      title,
      synopsis,
      image,
      ...(poster ? { poster } : {}),
      imdbId: "",
      type: isSeries ? "series" : "movie",
      ...(tags.length > 0 ? { tags } : {}),
      ...(cast && cast.length > 0 ? { cast } : {}),
      ...(rating ? { rating } : {}),
      linkList,
    };
  } catch (err) {
    throwProviderError("MovieBoxV2", "meta", err);
  }
};
