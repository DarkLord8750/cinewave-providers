import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  makeMovieMeta,
  parseOgMeta,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Info, ProviderContext } from "../../providers/types";

const BASE = "https://spankbang.com";
const COOKIE =
  "age_pass=1; cookie_consent_required=0; show_cookie_consent_modal=0; av=simple:True:True; backend_version=main; media_layout=four-col; coc=IN; country=US";
const PROVIDER = "SpankBang";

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
    const rawTitle =
      $("h1[title]").first().attr("title") ||
      $("h1").first().text() ||
      og.title ||
      "Video";
    const title = cleanText(rawTitle)
      .replace(/^Watch\s+/i, "")
      .split(" - SpankBang")[0]
      .split(" - Free Porn")[0]
      .trim();
    const image = absUrl(
      og.image || $("div#video_container video").first().attr("poster") || "",
      link,
    );
    const synopsis = cleanText(
      og.description || $("div.bottom p:nth-of-type(2)").first().text() || title,
    );
    const tags: string[] = [];
    const seenTags = new Set<string>();
    $("div.searches a, div.tags a, a[href*='/tag/']").each((_: number, elem: any) => {
      const t = cleanText($(elem).text());
      if (t && !seenTags.has(t)) {
        seenTags.add(t);
        tags.push(t);
      }
    });
    const cast: string[] = [];
    const seenCast = new Set<string>();
    $("a[href*='/pornstar/'], a[href*='/creator/']").each((_: number, elem: any) => {
      const name = cleanText($(elem).text());
      if (name && !seenCast.has(name)) {
        seenCast.add(name);
        cast.push(name);
      }
    });
    return makeMovieMeta({ title, link, image, synopsis, tags, cast });
  } catch (err) {
    throwProviderError(PROVIDER, "getMeta", err);
  }
};
