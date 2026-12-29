import { cleanText, cxxxGetHtml, makeMovieMeta, parseOgMeta } from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Info, ProviderContext } from "../../providers/types";

const BASE = "https://www.xvv1deos.com";
const PROVIDER = "xVideos";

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
    const h2Clone = $("h2.page-title").first().clone();
    h2Clone.find("span").remove();
    const title = cleanText(h2Clone.text() || og.title || "Video");
    const synopsis = cleanText($("div.video-description-text").first().text() || og.description);
    const tags: string[] = [];
    const seen = new Set<string>();
    $("div.video-tags-list li a.is-keyword").each((_: number, elem: any) => {
      const t = cleanText($(elem).text());
      if (t && !seen.has(t)) {
        seen.add(t);
        tags.push(t);
      }
    });
    const uploader = cleanText(
      $("div.video-tags-list li.main-uploader a.uploader-tag span.name").first().text(),
    );
    return makeMovieMeta({
      title,
      link,
      image: og.image,
      synopsis,
      tags,
      cast: uploader ? [uploader] : undefined,
    });
  } catch (err) {
    throwProviderError(PROVIDER, "getMeta", err);
  }
};
