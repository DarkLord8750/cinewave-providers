import {
  cleanText,
  cxxxGetHtml,
  makeMovieMeta,
  parseOgMeta,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Info, ProviderType } from "../../providers/types";

const BASE_URL = "https://xxxparodyhd.net";
const PROVIDER_NAME = "BluMovies";

function readChips($: any, label: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  $(`div:contains("${label}") > div.row__v > div.chips > a`).each((_: number, el: any) => {
    const t = cleanText($(el).text());
    if (t && !seen.has(t)) {
      seen.add(t);
      out.push(t);
    }
  });
  return out;
}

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
    const rawPlot = cleanText($("div.desc > p").first().text());
    const synopsis = rawPlot
      .replace(
        "Premium PPM allows us to bring you the best Adult content from the hottest studios.",
        "",
      )
      .split("for every second watched.")[0]
      .trim() || og.description;
    const tags = Array.from(new Set([...readChips($, "Genres"), ...readChips($, "Studio")]));
    const cast = readChips($, "Pornstars");
    return makeMovieMeta({
      title: og.title,
      link,
      image: og.image,
      synopsis,
      tags,
      cast,
    });
  } catch (err) {
    throwProviderError(PROVIDER_NAME, "getMeta", err);
  }
};
