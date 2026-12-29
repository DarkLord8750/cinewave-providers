import { DEFAULT_REQUEST_TIMEOUT_MS } from "../http";
import { throwProviderError } from "../providerErrors";
import { Info, Link, ProviderContext } from "../types";
import { PIKASHOW_BASES } from "./posts";

export const getMeta = async function ({
  link,
  providerContext,
}: {
  link: string;
  providerContext: ProviderContext;
}): Promise<Info> {
  try {
    const raw = String(link || "").trim();
    const parts = raw.startsWith("pika|") ? raw.split("|") : ["pika", "movie", raw];
    const kind = parts[1] || "movie";
    const id = parts[2] || raw;
    if (!id) throw new Error("Invalid Pikashow ID.");

    let data: any = null;
    for (const base of PIKASHOW_BASES) {
      try {
        const res = await providerContext.axios.get(
          `${base}/v1/api/video?id=${encodeURIComponent(id)}`,
          {
            headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json" },
            timeout: DEFAULT_REQUEST_TIMEOUT_MS,
            validateStatus: () => true,
          },
        );
        if (!res || res.status < 200 || res.status >= 300) continue;
        const body = typeof res.data === "string" ? JSON.parse(res.data) : res.data;
        data = body?.data ?? body;
        if (data && typeof data === "object") break;
      } catch {
        // Try next mirror.
      }
    }
    if (!data) {
      throw new Error("Pikashow API hosts are unreachable.");
    }

    const title = String(data.title || data.name || id).trim();
    const image = String(data.poster || data.image || data.cover || "").trim();
    const synopsis = String(data.description || data.plot || "").trim();
    const seasons = Array.isArray(data.seasons) ? data.seasons : [];
    const isSeries = kind === "series" || seasons.length > 0;
    const linkList: Link[] = [];

    if (isSeries && seasons.length > 0) {
      for (const s of seasons) {
        const seNum = Number(s?.season) || linkList.length + 1;
        const eps = Array.isArray(s?.episodes) ? s.episodes : [];
        linkList.push({
          title: `Season ${seNum}`,
          seasonNumber: seNum,
          directLinks: eps.map((ep: any, idx: number) => ({
            title: `Episode ${ep?.episode || idx + 1}`,
            seasonNumber: seNum,
            episodeNumber: Number(ep?.episode) || idx + 1,
            link: JSON.stringify({
              id,
              videoUrl: ep?.videoUrl || ep?.playUrl || ep?.url || "",
              headerStr: ep?.headerStr || data.headerStr || "",
              uaStr: ep?.uaStr || ep?.uastr || data.uaStr || "",
            }),
            type: "series" as const,
          })),
        });
      }
    } else {
      linkList.push({
        title: "Movie",
        directLinks: [
          {
            title: "Play",
            link: JSON.stringify({
              id,
              videoUrl: data.videoUrl || data.playUrl || data.url || "",
              headerStr: data.headerStr || "",
              uaStr: data.uaStr || data.uastr || "",
            }),
            type: "movie",
          },
        ],
      });
    }

    return {
      title,
      synopsis,
      image,
      imdbId: "",
      type: isSeries ? "series" : "movie",
      linkList,
    };
  } catch (err) {
    throwProviderError("Pikashow V1", "meta", err);
  }
};
