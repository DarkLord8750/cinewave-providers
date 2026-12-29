import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  makeMovieMeta,
  parseOgMeta,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Info, ProviderType } from "../../providers/types";

const BASE_URL = "https://incestflix.com.co";
const PROVIDER_NAME = "IncestFlix";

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
    const title = og.title.replace(/\s*-\s*IncestFlix\s*$/i, "").trim() || PROVIDER_NAME;
    const image = og.image || absUrl($("video").first().attr("poster"), BASE_URL);
    const tags: string[] = [];
    const tagSeen = new Set<string>();
    $("a.cat, a.tag").each((_: number, el: any) => {
      const t = cleanText($(el).text());
      if (t && !tagSeen.has(t)) {
        tagSeen.add(t);
        tags.push(t);
      }
    });
    const cast: string[] = [];
    const castSeen = new Set<string>();
    $(".model-list a").each((_: number, el: any) => {
      const c = cleanText($(el).text());
      if (c && !castSeen.has(c)) {
        castSeen.add(c);
        cast.push(c);
      }
    });
    return makeMovieMeta({
      title,
      link,
      image,
      synopsis: og.description,
      tags,
      cast,
    });
  } catch (err) {
    throwProviderError(PROVIDER_NAME, "getMeta", err);
  }
};
