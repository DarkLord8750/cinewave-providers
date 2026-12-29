import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  getImgSrc,
  makeMovieMeta,
  parseOgMeta,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Info, ProviderType } from "../../providers/types";

const BASE_URL = "https://mangoporn.net";
const PROVIDER_NAME = "Mangoporn";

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
    const title = cleanText($("div.data > h1").first().text()) || og.title;
    const img = $("div.poster > img").first();
    const image =
      absUrl(img.attr("data-wpfc-original-src"), BASE_URL) ||
      getImgSrc(img, BASE_URL) ||
      og.image;
    return makeMovieMeta({
      title,
      link,
      image,
      synopsis: og.description,
    });
  } catch (err) {
    throwProviderError(PROVIDER_NAME, "getMeta", err);
  }
};
