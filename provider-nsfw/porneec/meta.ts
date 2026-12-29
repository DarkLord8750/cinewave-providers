import {
  cleanText,
  cxxxGet,
  isCloudflareBlock,
  makeMovieMeta,
  parseOgMeta,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Info, ProviderType } from "../../providers/types";

const BASE_URL = "https://porneec.com";
const PROVIDER_NAME = "Porneec";

export const getMeta = async function ({
  link,
  providerContext,
}: Parameters<ProviderType["GetMetaData"]>[0]): Promise<Info> {
  try {
    const res = await cxxxGet(providerContext, link, {
      referer: `${BASE_URL}/`,
    });
    const hasMarkup =
      /<html/i.test(res.text) &&
      (res.text.includes("thumb-block") ||
        res.text.includes("player-x.php") ||
        res.text.includes("wp-content") ||
        /<iframe/i.test(res.text));
    if (!hasMarkup && isCloudflareBlock(res.status, res.text)) {
      throw new Error("Cloudflare verification required for this source.");
    }
    const $ = providerContext.cheerio.load(res.text);
    const og = parseOgMeta($, link);
    const title = cleanText($("h1").first().text()) || og.title || "Video";
    const synopsis =
      cleanText($('[class*="description"]').first().text()) || og.description;
    const tags: string[] = [];
    const seen = new Set<string>();
    $('[class*="categor"] a, a[href*="/tag/"]').each((_: number, el: any) => {
      const t = cleanText($(el).text());
      if (t && t.length < 40 && !seen.has(t)) {
        seen.add(t);
        tags.push(t);
      }
    });
    return makeMovieMeta({
      title,
      link,
      image: og.image,
      synopsis,
      tags: tags.slice(0, 12),
    });
  } catch (err) {
    throwProviderError(PROVIDER_NAME, "getMeta", err);
  }
};
