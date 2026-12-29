import {
  absUrl,
  cxxxGet,
  cxxxGetHtml,
  makeMovieMeta,
  parseOgMeta,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Info, ProviderContext } from "../../providers/types";
import { BASE_URL } from "./posts";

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
    let image = og.image;
    const iframe = absUrl($("#video-code iframe").first().attr("src"), link);
    if (iframe) {
      try {
        const res = await cxxxGet(providerContext, iframe, {
          referer: link,
          timeout: 8000,
          signal,
        });
        if (res.text) {
          const $i = providerContext.cheerio.load(res.text);
          const poster = absUrl($i("div#vplayer > img").first().attr("src"), iframe);
          if (poster) image = poster;
        }
      } catch {
        // Keep og:image fallback.
      }
    }
    return makeMovieMeta({
      title: og.title,
      link,
      image,
      synopsis: og.description,
    });
  } catch (err) {
    throwProviderError("Xtapes", "meta", err);
  }
};
