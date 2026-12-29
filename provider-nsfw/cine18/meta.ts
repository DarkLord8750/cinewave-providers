import { cleanText, cxxxGetJson, makeMovieMeta } from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Info, ProviderContext } from "../../providers/types";

const BASE_URL = "https://server.cinewebby.com";
const API_URL = `${BASE_URL}/api/user`;

interface Cine18Video {
  uid: string;
  name?: string;
  video_link?: string;
  thumbnail?: string;
}

interface Cine18Card {
  uid: string;
  title?: string;
  portrait_img?: string;
  banner_img?: string;
  tags?: string;
  description?: string;
  rating?: number;
  image_type?: string;
  videos?: Cine18Video[];
}

export const getMeta = async ({
  link,
  signal,
  providerContext,
}: {
  link: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Info> => {
  try {
    const cardUid = decodeURIComponent(
      link.split(/[?#]/)[0].replace(/\/+$/, "").split("/").pop() || "",
    );
    const card = await cxxxGetJson<Cine18Card>(
      providerContext,
      `${API_URL}/video-card/${encodeURIComponent(cardUid)}`,
      { referer: `${BASE_URL}/`, signal },
    );
    if (!card?.uid) throw new Error("Unable to load video card");

    const title = cleanText(card.title) || "Cine18 Video";
    const image =
      card.image_type === "landscape"
        ? card.banner_img || card.portrait_img || ""
        : card.portrait_img || card.banner_img || "";
    const tags = card.tags
      ? card.tags
          .split(",")
          .map((t) => cleanText(t))
          .filter(Boolean)
      : [];
    const videos = Array.isArray(card.videos) ? card.videos : [];

    if (videos.length > 1) {
      return {
        title,
        synopsis: cleanText(card.description || title),
        image,
        poster: image,
        imdbId: "",
        type: "series",
        ...(tags.length > 0 ? { tags } : {}),
        ...(card.rating ? { rating: String(card.rating) } : {}),
        linkList: [
          {
            title: "Episodes",
            directLinks: videos.map((v, idx) => {
              const epTitle = cleanText(v.name) || `Episode ${idx + 1}`;
              return {
                title: epTitle,
                episodeNumber: idx + 1,
                link: `${card.uid}|${v.uid}`,
                type: "series" as const,
                ...(v.thumbnail ? { image: v.thumbnail } : {}),
              };
            }),
          },
        ],
      };
    }

    const first = videos[0];
    return makeMovieMeta({
      title,
      link: `${card.uid}|${first?.uid || ""}`,
      image,
      synopsis: card.description,
      tags,
      rating: card.rating ? String(card.rating) : undefined,
    });
  } catch (err) {
    throwProviderError("Cine18", "meta", err);
  }
};
