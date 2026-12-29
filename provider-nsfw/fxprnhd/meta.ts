import {
  cleanText,
  cxxxGetHtml,
  makeMovieMeta,
  parseOgMeta,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Info, ProviderType } from "../../providers/types";

const BASE_URL = "https://fxpornhd.com";
const PROVIDER_NAME = "FXPrnHD";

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
      cleanText($("div.title-views > h1").first().text()) || og.title || "Video";
    const tags: string[] = [];
    $("div.tags-list > i").each((_: number, el: any) => {
      const t = cleanText($(el).text());
      if (t) tags.push(t);
    });
    const cast: string[] = [];
    $("div#rmjs-1 p:nth-child(1) a:nth-child(2) > strong").each((_: number, el: any) => {
      const c = cleanText($(el).text());
      if (c) cast.push(c);
    });
    return makeMovieMeta({
      title,
      link,
      image: og.image,
      synopsis: og.description || title,
      tags,
      cast,
    });
  } catch (err) {
    throwProviderError(PROVIDER_NAME, "getMeta", err);
  }
};
