import {
  CXXX_UA,
  dedupeCxxxStreams,
  handleCxxxStreamError,
  inferQuality,
  inferStreamType,
} from "../cxxxCommon";
import type { ProviderContext, Stream } from "../../providers/types";
import { BASE_URL } from "./catalog";
import { desimaalApiGet } from "./posts";

export const getStream = async function ({
  link,
  signal,
  providerContext,
}: {
  link: string;
  type?: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
  isDownload?: boolean;
}): Promise<Stream[]> {
  try {
    const id = String(link || "").replace(/\/+$/, "").split("/").pop() || "";
    if (!id) return [];
    const json = await desimaalApiGet(
      providerContext,
      `/videos/${encodeURIComponent(id)}/play-url`,
      signal,
    );
    const videoUrl = String(json?.data?.video || "").trim();
    if (!/^https?:\/\//i.test(videoUrl)) return [];
    return dedupeCxxxStreams([
      {
        server: "Desimaal",
        link: videoUrl,
        type: inferStreamType(videoUrl),
        quality: inferQuality(videoUrl),
        headers: {
          "User-Agent": CXXX_UA,
          Referer: `${BASE_URL}/`,
        },
      },
    ]);
  } catch (err) {
    handleCxxxStreamError("Desimaal", err);
  }
};
