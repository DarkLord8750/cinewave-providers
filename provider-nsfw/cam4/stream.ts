import {
  CXXX_UA,
  cxxxGetJson,
  handleCxxxStreamError,
} from "../cxxxCommon";
import type { ProviderContext, Stream } from "../../providers/types";

const BASE_URL = "https://www.cam4.com";

interface Cam4StreamInfo {
  cdnURL?: string;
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
    const username = decodeURIComponent(
      link.split(/[?#]/)[0].replace(/\/+$/, "").split("/").pop() || "",
    ).trim();
    if (!username) return [];

    const apiUrl = `${BASE_URL}/rest/v1.0/profile/${encodeURIComponent(username)}/streamInfo`;
    const data = await cxxxGetJson<Cam4StreamInfo>(providerContext, apiUrl, {
      referer: `${BASE_URL}/${encodeURIComponent(username)}`,
      signal,
    });
    const cdnUrl = String(data?.cdnURL || "").trim();
    if (!/^https?:\/\//i.test(cdnUrl)) return [];

    return [
      {
        server: "Cam4 Live",
        link: cdnUrl,
        type: "m3u8",
        quality: "auto",
        tag: "LIVE",
        headers: {
          "User-Agent": CXXX_UA,
          Referer: `${BASE_URL}/`,
        },
      },
    ];
  } catch (err) {
    handleCxxxStreamError("Cam4 Live", err);
  }
};
