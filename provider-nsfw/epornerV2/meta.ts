import { cleanText, cxxxGetHtml, makeMovieMeta, parseOgMeta } from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Info, ProviderContext } from "../../providers/types";

const BASE = "https://www.eporner.com";
const PROVIDER = "Eporner V2";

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
    const title = (og.title || $("title").first().text().split(" - EPORNER")[0] || "Video").trim();
    const tags: string[] = [];
    const seen = new Set<string>();
    $("div.video-tags a, a[href*='/cat/']").each((_: number, elem: any) => {
      const t = cleanText($(elem).text());
      if (t && !seen.has(t)) {
        seen.add(t);
        tags.push(t);
      }
    });
    return makeMovieMeta({
      title,
      link,
      image: og.image,
      synopsis: og.description,
      tags,
    });
  } catch (err) {
    throwProviderError(PROVIDER, "getMeta", err);
  }
};
