import {
  cleanText,
  cxxxGetHtml,
  makeMovieMeta,
  parseOgMeta,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Info, ProviderType } from "../../providers/types";

const BASE_URL = "https://familypornhd.com";
const PROVIDER_NAME = "FamilyPornHD";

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
      cleanText($("h1.entry-title").first().text()) ||
      cleanText($("h1").first().text()) ||
      og.title ||
      "Video";
    const synopsis =
      og.description || cleanText($(".entry-content p").first().text()) || title;
    const tags: string[] = [];
    const seen = new Set<string>();
    $('a[rel="tag"], a[href*="/category/"]').each((_: number, el: any) => {
      const t = cleanText($(el).text());
      if (t && !seen.has(t)) {
        seen.add(t);
        tags.push(t);
      }
    });
    return makeMovieMeta({
      title,
      link,
      image: og.image,
      synopsis,
      tags,
    });
  } catch (err) {
    throwProviderError(PROVIDER_NAME, "getMeta", err);
  }
};
