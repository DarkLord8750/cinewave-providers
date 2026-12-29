import { netMirrorGetMeta, setNetMirrorWebViewEnabled } from "../netMirrorCommon";
import { Info, ProviderContext } from "../types";
import { decodeMobileLink, encodeMobileLink } from "./posts";

setNetMirrorWebViewEnabled(false);

export const getMeta = async function ({
  link,
  providerContext,
}: {
  link: string;
  providerContext: ProviderContext;
}): Promise<Info> {
  const { prefix, link: innerLink } = decodeMobileLink(link);
  const info = await netMirrorGetMeta({
    link: innerLink,
    prefix,
    providerContext,
  });
  return {
    ...info,
    linkList: info.linkList.map((group) => ({
      ...group,
      ...(group.episodesLink
        ? { episodesLink: encodeMobileLink(prefix, group.episodesLink) }
        : {}),
      ...(group.directLinks
        ? {
            directLinks: group.directLinks.map((dl) => ({
              ...dl,
              link: encodeMobileLink(prefix, dl.link),
            })),
          }
        : {}),
    })),
  };
};
