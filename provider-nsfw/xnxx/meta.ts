import { cleanText, cxxxGetHtml, makeMovieMeta, parseOgMeta } from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Info, ProviderContext } from "../../providers/types";

const BASE = "https://www.txnhh.com";
const PROVIDER = "XNXX";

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
    const title = cleanText(og.title || $(".video-title strong").first().text() || "Video");
    const synopsis = cleanText($("p.video-description").first().text() || og.description);
    const tags: string[] = [];
    const seen = new Set<string>();
    $(".metadata-row.video-tags a:not(#suggestion)").each((_: number, elem: any) => {
      const t = cleanText($(elem).text());
      if (t && !seen.has(t)) {
        seen.add(t);
        tags.push(t);
      }
    });
    return makeMovieMeta({ title, link, image: og.image, synopsis, tags });
  } catch (err) {
    throwProviderError(PROVIDER, "getMeta", err);
  }
};
