import { netMirrorGetStream } from "../netMirrorCommon";
import { ProviderContext, Stream } from "../types";
import { decodeMobileLink } from "./posts";

export const getStream = async function ({
  link,
  type,
  signal,
  providerContext,
  isDownload,
}: {
  link: string;
  type?: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
  isDownload?: boolean;
}): Promise<Stream[]> {
  const { prefix, link: innerId } = decodeMobileLink(link);
  return netMirrorGetStream({
    id: innerId,
    type,
    prefix,
    signal,
    providerContext,
    isDownload,
  });
};
