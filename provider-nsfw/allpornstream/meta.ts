import {
  cleanText,
  cxxxGetHtml,
  makeMovieMeta,
  parseOgMeta,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Info, ProviderType } from "../../providers/types";

const BASE_URL = "https://allpornstream.com";
const PROVIDER_NAME = "AllPornStream";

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
      cleanText($("title").first().text().split(" | ")[0]) ||
      og.title;
    const previewMatch =
      /https:\/\/img\.apstream\.org\/nzb\/[^"\\]+preview_[^"\\]+\.webp/i.exec(html);
    const image = og.image || (previewMatch ? previewMatch[0] : "");
    const tags: string[] = [];
    const seen = new Set<string>();
    $('a[href*="/categories/"]').each((_: number, el: any) => {
      const t = cleanText($(el).text());
      if (t && !seen.has(t)) {
        seen.add(t);
        tags.push(t);
      }
    });
    return makeMovieMeta({
      title,
      link,
      image,
      synopsis: og.description,
      tags,
    });
  } catch (err) {
    throwProviderError(PROVIDER_NAME, "getMeta", err);
  }
};
