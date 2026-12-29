import {
  cleanText,
  cxxxGetHtml,
  makeMovieMeta,
  parseOgMeta,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Info, ProviderContext } from "../../providers/types";

const BASE_URL = "https://vlxx.sex";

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
    const html = await cxxxGetHtml(providerContext, link, {
      referer: `${BASE_URL}/`,
      signal,
    });
    const $ = providerContext.cheerio.load(html);
    const og = parseOgMeta($, link);
    const container = $("div#container");
    const title = cleanText(container.find("h2").first().text()) || og.title || "Vlxx";
    const synopsis = cleanText(
      container.find("div.video-description").first().text() || og.description || title,
    );
    return makeMovieMeta({ title, link, image: og.image, synopsis });
  } catch (err) {
    throwProviderError("Vlxx", "meta", err);
  }
};
