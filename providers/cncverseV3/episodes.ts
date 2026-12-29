import { netMirrorGetEpisodes, setNetMirrorWebViewEnabled } from "../netMirrorCommon";
import { EpisodeLink, ProviderContext } from "../types";
import { decodeMobileLink, encodeMobileLink } from "./posts";

setNetMirrorWebViewEnabled(false);

export const getEpisodes = async function ({
  url,
  providerContext,
}: {
  url: string;
  providerContext: ProviderContext;
}): Promise<EpisodeLink[]> {
  const { prefix, link: innerUrl } = decodeMobileLink(url);
  const episodes = await netMirrorGetEpisodes({
    seasonId: innerUrl,
    prefix,
    providerContext,
  });
  return episodes.map((ep) => ({
    ...ep,
    link: encodeMobileLink(prefix, ep.link),
  }));
};
