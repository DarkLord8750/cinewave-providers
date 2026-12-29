import {
  CXXX_UA,
  cleanText,
  cxxxGetJson,
  dedupeCxxxStreams,
  handleCxxxStreamError,
  inferQuality,
  inferStreamType,
} from "../cxxxCommon";
import type { ProviderContext, Stream } from "../../providers/types";

const BASE_URL = "https://server.cinewebby.com";
const API_URL = `${BASE_URL}/api/user`;

interface Cine18Video {
  uid: string;
  name?: string;
  video_link?: string;
}

interface Cine18Card {
  videos?: Cine18Video[];
}

export const getStream = async ({
  link,
  signal,
  providerContext,
}: {
  link: string;
  type?: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Stream[]> => {
  try {
    const [rawCard, rawVideo = ""] = String(link || "").split("|");
    const cardUid = decodeURIComponent(rawCard.split("/").pop() || "").trim();
    const videoUid = decodeURIComponent(rawVideo.split("/").pop() || "").trim();
    if (!cardUid) return [];

    const card = await cxxxGetJson<Cine18Card>(
      providerContext,
      `${API_URL}/video-card/${encodeURIComponent(cardUid)}`,
      { referer: `${BASE_URL}/`, signal },
    );
    const allVideos = Array.isArray(card?.videos)
      ? card.videos.filter((v) => v?.video_link && /^https?:\/\//i.test(v.video_link.trim()))
      : [];
    const matched = videoUid
      ? allVideos.filter((v) => v.uid === videoUid)
      : [];
    const sources = matched.length > 0 ? matched : allVideos;

    const streams: Stream[] = [];
    for (const v of sources) {
      const rawUrl = String(v.video_link || "").trim();
      const encodedUrl = encodeURI(rawUrl).replace(/%25([0-9a-fA-F]{2})/g, "%$1");
      const label =
        sources.length > 1 ? cleanText(v.name) || v.uid : "Cine18";
      streams.push({
        server: label,
        link: encodedUrl,
        type: inferStreamType(encodedUrl),
        quality: inferQuality(encodedUrl),
        headers: {
          "User-Agent": CXXX_UA,
          Referer: `${BASE_URL}/`,
        },
      });
    }

    return dedupeCxxxStreams(streams);
  } catch (err) {
    handleCxxxStreamError("Cine18", err);
  }
};
