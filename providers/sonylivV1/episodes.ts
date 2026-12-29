import { EpisodeLink, ProviderContext } from "../types";
import { SONYLIV_BUNDLE_BASE, SONYLIV_DETAIL_BASE, sonyApiGet } from "./api";

export const getEpisodes = async function ({
  url,
  providerContext,
}: {
  url: string;
  providerContext: ProviderContext;
}): Promise<EpisodeLink[]> {
  try {
    const raw = String(url || "").trim();
    const id = raw.startsWith("slv1|season|") ? raw.slice(12).trim() : raw;
    if (!id) return [];

    let data = await sonyApiGet(
      providerContext,
      `${SONYLIV_DETAIL_BASE}${encodeURIComponent(id)}?kids_safe=false`,
    );
    let root = data?.resultObj?.containers?.[0];
    let items = Array.isArray(root?.containers) ? root.containers : [];

    if (items.length === 0) {
      data = await sonyApiGet(
        providerContext,
        `${SONYLIV_BUNDLE_BASE}${encodeURIComponent(id)}?from=0&to=100`,
      );
      root = data?.resultObj?.containers?.[0];
      items = Array.isArray(root?.containers) ? root.containers : [];
    }

    const episodes: EpisodeLink[] = [];
    for (const item of items) {
      const meta = item?.metadata || {};
      const cid = String(meta.contentId || item?.id || "").trim();
      if (!cid) continue;
      const epNo = Number(meta.episodeNumber);
      const epTitle = String(
        meta.episodeTitle || meta.title || (Number.isFinite(epNo) ? `Episode ${epNo}` : `Episode ${episodes.length + 1}`),
      ).trim();
      const emf = meta.emfAttributes || {};
      const image = String(emf.landscape_thumb || emf.portrait_thumb || "").trim();
      episodes.push({
        title: Number.isFinite(epNo) && epNo > 0 ? `E${epNo} - ${epTitle}` : epTitle,
        link: `slv1|play|${cid}`,
        ...(Number.isFinite(epNo) && epNo > 0 ? { episodeNumber: epNo } : {}),
        ...(image ? { image } : {}),
      });
    }
    return episodes;
  } catch (err) {
    console.error("SonyLIV V1 getEpisodes error:", (err as any)?.message || err);
    return [];
  }
};
