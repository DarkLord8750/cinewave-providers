import { cxxxGetHtml, makeMovieMeta, parseOgMeta } from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Info, ProviderContext } from "../../providers/types";

const BASE_URL = "https://chaturbate.com";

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
    const username = decodeURIComponent(
      link.split(/[?#]/)[0].replace(/\/+$/, "").split("/").pop() || "Live Room",
    );
    try {
      const html = await cxxxGetHtml(providerContext, link, {
        referer: `${BASE_URL}/`,
        signal,
      });
      const $ = providerContext.cheerio.load(html);
      const og = parseOgMeta($, link);
      return makeMovieMeta({
        title: og.title || `${username} (Live)`,
        link,
        image: og.image,
        synopsis: og.description || `Live cam stream: ${username}`,
        tags: ["Live"],
      });
    } catch {
      return makeMovieMeta({
        title: `${username} (Live)`,
        link,
        synopsis: `Live cam stream: ${username}`,
        tags: ["Live"],
      });
    }
  } catch (err) {
    throwProviderError("Chaturbate Live", "meta", err);
  }
};
