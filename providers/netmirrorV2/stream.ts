import { attachHlsDownloadOptions } from "../hlsDownloadOptions";
import {
  resolveEclipsiaPayload,
  runEclipsiaScrapers,
  type EclipsiaScraperEntry,
} from "../eclipsiaBridge";
import { throwProviderError } from "../providerErrors";
import { ProviderContext, Stream } from "../types";
import { run as runSoryn } from "./soryn";

const SCRAPERS: EclipsiaScraperEntry[] = [
  { id: "netmirrorV2", name: "NetmirrorV2", run: runSoryn },
];

export const getStream = async function ({
  link,
  type,
  signal,
  isDownload,
  providerContext,
}: {
  link: string;
  type?: string;
  signal?: AbortSignal;
  isDownload?: boolean;
  providerContext: ProviderContext;
}): Promise<Stream[]> {
  try {
    const payload = await resolveEclipsiaPayload(link, type, providerContext);
    if (!payload) return [];

    const streams = await runEclipsiaScrapers(
      SCRAPERS,
      payload,
      providerContext,
      signal,
      { concurrency: 1, perScraperTimeoutMs: 20000, isDownload },
    );
    return attachHlsDownloadOptions(streams, providerContext.axios, signal);
  } catch (err) {
    throwProviderError("NetmirrorV2", "stream", err);
  }
};
