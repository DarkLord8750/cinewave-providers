import {
  cleanText,
  cxxxGetHtml,
  makeMovieMeta,
  parseOgMeta,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Info, ProviderType } from "../../providers/types";

const BASE_URL = "https://www.porngrey.net";
const PROVIDER_NAME = "Porngrey";

export const getMeta = async function ({
  link,
  providerContext,
}: Parameters<ProviderType["GetMetaData"]>[0]): Promise<Info> {
  try {
    const html = await cxxxGetHtml(providerContext, link, {
      referer: `${BASE_URL}/`,
    });
    const $ = providerContext.cheerio.load(html);
    const og = parseOgMeta($, link);
    const title =
      cleanText($('meta[property="og:title"]').attr("content")) ||
      cleanText($("title").first().text().split(" #")[0]) ||
      og.title;
    const tags: string[] = [];
    const tagSeen = new Set<string>();
    $('a[href*="/category/"], a[href*="/tag/"]').each((_: number, el: any) => {
      const t = cleanText($(el).text());
      if (t && !tagSeen.has(t)) {
        tagSeen.add(t);
        tags.push(t);
      }
    });
    const cast: string[] = [];
    const castSeen = new Set<string>();
    $('a[href*="/model/"], a[href*="/pornstar/"]').each((_: number, el: any) => {
      const c = cleanText($(el).text());
      if (c && !castSeen.has(c)) {
        castSeen.add(c);
        cast.push(c);
      }
    });
    return makeMovieMeta({
      title,
      link,
      image: og.image,
      synopsis: og.description,
      tags,
      cast,
    });
  } catch (err) {
    throwProviderError(PROVIDER_NAME, "getMeta", err);
  }
};
