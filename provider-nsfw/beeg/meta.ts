import { cleanText, cxxxGetHtml, makeMovieMeta, parseOgMeta } from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Info, ProviderContext } from "../../providers/types";

const BASE = "https://beeg.porn";
const PROVIDER = "Beeg";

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
    const title = cleanText($("h1").first().text() || og.title || "Video");
    const tags: string[] = [];
    const seen = new Set<string>();
    $("[class*=categor] a, a[href*='/category/']").each((_: number, elem: any) => {
      const t = cleanText($(elem).text());
      if (t && t.length < 40 && !seen.has(t)) {
        seen.add(t);
        tags.push(t);
      }
    });
    return makeMovieMeta({ title, link, image: og.image, synopsis: og.description || title, tags });
  } catch (err) {
    throwProviderError(PROVIDER, "getMeta", err);
  }
};
