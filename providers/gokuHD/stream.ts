import { ProviderContext, Stream } from "../types";
import { getStream as cinewaveGetStream } from "../cinewave/stream";

export async function getStream({
  link,
  type,
  signal,
  providerContext,
  isDownload,
}: {
  link: string;
  type: string;
  signal: AbortSignal;
  providerContext: ProviderContext;
  isDownload?: boolean;
}): Promise<Stream[]> {
  const safeLink = String(link || "").trim();
  if (!safeLink) return [];
  const { axios, commonHeaders } = providerContext;

  if (safeLink.includes("filebee") || safeLink.includes("filepress")) {
    try {
      const pageRes = await axios.get(safeLink, {
        signal,
        headers: { ...commonHeaders, Referer: safeLink },
        timeout: 12000,
        validateStatus: () => true,
      });
      const finalUrl = String(
        pageRes?.request?.res?.responseUrl || pageRes?.config?.url || safeLink,
      );
      const idMatch = /\/file\/([a-zA-Z0-9_-]+)/i.exec(finalUrl);
      const originMatch = /^(https?:\/\/[^/]+)/i.exec(finalUrl);
      if (idMatch && originMatch) {
        const base = originMatch[1];
        const tokenRes = await axios.post(
          `${base}/api/file/downlaod/`,
          { id: idMatch[1], method: "indexDownlaod", captchaValue: null },
          {
            headers: {
              "Content-Type": "application/json",
              Referer: base,
              "User-Agent": commonHeaders?.["User-Agent"] || "Mozilla/5.0",
            },
            signal,
            timeout: 10000,
            validateStatus: () => true,
          },
        );
        const fileToken = tokenRes?.data?.status ? tokenRes.data.data : "";
        if (fileToken) {
          const dlRes = await axios.post(
            `${base}/api/file/downlaod2/`,
            { id: fileToken, method: "indexDownlaod", captchaValue: null },
            {
              headers: {
                "Content-Type": "application/json",
                Referer: base,
                "User-Agent": commonHeaders?.["User-Agent"] || "Mozilla/5.0",
              },
              signal,
              timeout: 10000,
              validateStatus: () => true,
            },
          );
          const fileUrl = dlRes?.data?.data?.[0];
          if (typeof fileUrl === "string" && /^https?:\/\//i.test(fileUrl)) {
            return [{ server: "FilePress", link: fileUrl, type: "mkv" }];
          }
        }
      }
    } catch (e) {
      console.warn("FilePress extraction failed, falling back to cinewave stream", e);
    }
  }

  if (safeLink.includes("fastdl")) {
    try {
      const res = await axios.get(safeLink, {
        signal,
        headers: {
          ...commonHeaders,
          Referer: safeLink,
        },
      });
      const text =
        typeof res.data === "string" ? res.data : JSON.stringify(res.data);
      const reurlMatch = text.match(/var\s+reurl\s*=\s*"([^"]+)";/i);
      if (reurlMatch) {
        let directLink = reurlMatch[1];
        if (directLink.includes("link=")) {
          directLink = directLink.split("link=").slice(1).join("link=");
        }
        if (
          directLink.startsWith("http%3A") ||
          directLink.startsWith("https%3A")
        ) {
          directLink = decodeURIComponent(directLink);
        }
        if (directLink.startsWith("http")) {
          return [
            {
              server: "FastDL",
              link: directLink,
              type: "mkv",
            },
          ];
        }
      }
    } catch (e) {
      console.warn("FastDL extraction failed, falling back to cinewave stream", e);
    }
  }

  return cinewaveGetStream({
    link: safeLink,
    type,
    signal,
    providerContext,
    isDownload,
  });
}

