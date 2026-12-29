import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  makeMovieMeta,
  parseOgMeta,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Info, ProviderContext } from "../../providers/types";

const BASE = "https://www.pornhub.com";
const COOKIE = "hasVisited=1; accessAgeDisclaimerPH=1";
const PROVIDER = "Pornhub V2";

export const getMeta = async function ({
  link,
  providerContext,
}: {
  link: string;
  providerContext: ProviderContext;
}): Promise<Info> {
  try {
    const html = await cxxxGetHtml(providerContext, link, {
      referer: `${BASE}/`,
      cookie: COOKIE,
    });
    const $ = providerContext.cheerio.load(html);
    const og = parseOgMeta($, link);
    const title = cleanText($(".title span").first().text() || og.title || "Video");
    const image = absUrl(
      $("div.video-wrapper .mainPlayerDiv img").first().attr("src") || og.image,
      link,
    );
    const tags: string[] = [];
    const seenTags = new Set<string>();
    $("div.categoriesWrapper a").each((_: number, elem: any) => {
      const t = cleanText($(elem).text()).replace(/,\s*$/, "");
      if (t && !seenTags.has(t)) {
        seenTags.add(t);
        tags.push(t);
      }
    });
    const cast: string[] = [];
    const seenCast = new Set<string>();
    $("div.video-wrapper div.video-info-row.userRow div.userInfo div.usernameWrap a").each(
      (_: number, elem: any) => {
        const name = cleanText($(elem).text());
        if (name && !seenCast.has(name)) {
          seenCast.add(name);
          cast.push(name);
        }
      },
    );
    return makeMovieMeta({
      title,
      link,
      image,
      synopsis: og.description || title,
      tags,
      cast,
    });
  } catch (err) {
    throwProviderError(PROVIDER, "getMeta", err);
  }
};
