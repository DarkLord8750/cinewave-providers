import {
  cxxxGetHtml,
  makeMovieMeta,
  parseOgMeta,
} from "../cxxxCommon";
import { throwProviderError } from "../providerErrors";
import { Info, ProviderType } from "../types";

const BASE_URL = "https://internetchicks.com";
const PROVIDER_NAME = "InternetChicks";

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
    return makeMovieMeta({
      title: og.title,
      link,
      image: og.image,
      synopsis: og.description,
    });
  } catch (err) {
    throwProviderError(PROVIDER_NAME, "getMeta", err);
  }
};
