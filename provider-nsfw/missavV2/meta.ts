import { cxxxGetHtml, makeMovieMeta, parseOgMeta } from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Info, ProviderContext } from "../../providers/types";

const BASE = "https://missav.ws";
const PROVIDER = "MissAV V2";

export const getMeta = async function ({
  link,
  providerContext,
}: {
  link: string;
  providerContext: ProviderContext;
}): Promise<Info> {
  try {
    const html = await cxxxGetHtml(providerContext, link, { referer: `${BASE}/` });
    const $ = providerContext.cheerio.load(html);
    const og = parseOgMeta($, link);
    return makeMovieMeta({
      title: og.title || "Video",
      link,
      image: og.image,
      synopsis: og.description,
    });
  } catch (err) {
    throwProviderError(PROVIDER, "getMeta", err);
  }
};
