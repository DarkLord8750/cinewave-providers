import { throwProviderError } from "../providerErrors";
import { Info, Link, ProviderContext } from "../types";
import {
  SONYLIV_BUNDLE_BASE,
  SONYLIV_DETAIL_BASE,
  sonyApiGet,
} from "./api";

function parseLink(raw: string): { kind: string; id: string } {
  const s = String(raw || "").trim();
  if (s.startsWith("slv1|")) {
    const [, kind = "item", id = ""] = s.split("|");
    return { kind, id };
  }
  return { kind: "item", id: s };
}

export const getMeta = async function ({
  link,
  providerContext,
}: {
  link: string;
  providerContext: ProviderContext;
}): Promise<Info> {
  try {
    const { kind, id } = parseLink(link);
    if (!id) throw new Error("Invalid SonyLIV content ID.");

    if (kind === "jio") {
      return {
        title: `SonyLIV ${id}`,
        synopsis: "",
        image: "",
        imdbId: "",
        type: "movie",
        linkList: [
          {
            title: "Movie",
            directLinks: [
              { title: "Play", link: `slv1|play-jio|${id}`, type: "movie" },
            ],
          },
        ],
      };
    }

    const detailRes = await sonyApiGet(
      providerContext,
      `${SONYLIV_DETAIL_BASE}${encodeURIComponent(id)}?kids_safe=false`,
    );
    let container = detailRes?.resultObj?.containers?.[0];
    if (!container) {
      const bundleRes = await sonyApiGet(
        providerContext,
        `${SONYLIV_BUNDLE_BASE}${encodeURIComponent(id)}?from=0&to=50`,
      );
      container = bundleRes?.resultObj?.containers?.[0];
    }
    if (!container) {
      throw new Error("SonyLIV returned empty metadata.");
    }

    const meta = container.metadata || {};
    const emf = meta.emfAttributes || {};
    const title = String(meta.title || container.title || "SonyLIV Title").trim();
    const poster = String(emf.portrait_thumb || emf.landscape_thumb || "").trim();
    const image = String(
      emf.tv_background_image || emf.landscape_thumb || emf.masthead_background || poster,
    ).trim();
    const synopsis = String(
      meta.longDescription || meta.shortDescription || "",
    ).trim();
    const subtype = String(meta.objectSubtype || "").toUpperCase();

    const subContainers = Array.isArray(container.containers)
      ? container.containers
      : [];
    const bundleGroups = subContainers.filter(
      (c: any) => String(c?.layout || "").toUpperCase() === "BUNDLE_ITEM",
    );
    const isSeries =
      subtype.includes("SHOW") ||
      subtype.includes("SERIES") ||
      bundleGroups.length > 0;

    const tags: string[] = [];
    if (Array.isArray(meta.genres)) {
      meta.genres.forEach((g: any) => {
        if (typeof g === "string" && g.trim()) tags.push(g.trim());
      });
    }
    if (meta.releaseYear) tags.push(String(meta.releaseYear));

    const linkList: Link[] = [];

    if (isSeries && bundleGroups.length > 0) {
      for (const group of bundleGroups) {
        const gId = String(group?.id || "").trim();
        const gTitle = String(
          group?.metadata?.title || group?.title || "Episodes",
        ).trim();
        if (!gId) continue;
        linkList.push({
          title: gTitle,
          episodesLink: `slv1|season|${gId}`,
        });
      }
    } else if (kind === "bundle" || subtype.includes("MOVIE_BUNDLE")) {
      const bundleRes = await sonyApiGet(
        providerContext,
        `${SONYLIV_BUNDLE_BASE}${encodeURIComponent(id)}?from=0&to=20`,
      );
      const children = Array.isArray(
        bundleRes?.resultObj?.containers?.[0]?.containers,
      )
        ? bundleRes.resultObj.containers[0].containers
        : [];
      const fullMovie =
        children.find(
          (c: any) => String(c?.metadata?.objectSubtype || "").toUpperCase() === "MOVIE",
        ) || children[0];
      const playId = String(fullMovie?.metadata?.contentId || fullMovie?.id || id);
      linkList.push({
        title: "Movie",
        directLinks: [
          { title: "Play", link: `slv1|play|${playId}`, type: "movie" },
        ],
      });
    } else {
      const playId = String(meta.contentId || id);
      linkList.push({
        title: isSeries ? "Episodes" : "Movie",
        directLinks: [
          {
            title: isSeries ? "Episode 1" : "Play",
            link: `slv1|play|${playId}`,
            type: isSeries ? "series" : "movie",
          },
        ],
      });
    }

    return {
      title,
      synopsis,
      image,
      ...(poster ? { poster } : {}),
      imdbId: "",
      type: isSeries ? "series" : "movie",
      ...(tags.length > 0 ? { tags } : {}),
      linkList,
    };
  } catch (err) {
    throwProviderError("SonyLIV V1", "meta", err);
  }
};
