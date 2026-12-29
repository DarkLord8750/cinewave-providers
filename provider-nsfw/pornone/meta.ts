import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  makeMovieMeta,
  parseJsonSafe,
  parseOgMeta,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Info, ProviderContext } from "../../providers/types";

const BASE = "https://pornone.com";
const PROVIDER = "PornOne";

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
    const ld = parseJsonSafe<any>($('script[data-react-helmet="true"]').first().html() || "");
    const og = parseOgMeta($, link);

    const title = cleanText(ld?.name || og.title || "Video");
    const thumb = Array.isArray(ld?.thumbnailUrl) ? ld.thumbnailUrl[0] : ld?.thumbnailUrl;
    const image = absUrl(thumb || og.image, link);
    const synopsis = cleanText(ld?.description || og.description || title);
    return makeMovieMeta({ title, link, image, synopsis });
  } catch (err) {
    throwProviderError(PROVIDER, "getMeta", err);
  }
};
