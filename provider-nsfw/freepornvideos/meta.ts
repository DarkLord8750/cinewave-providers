import {
  cleanText,
  cxxxGetHtml,
  makeMovieMeta,
  parseOgMeta,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Info, ProviderContext } from "../../providers/types";

const BASE_URL = "https://www.freepornvideos.xxx";

export async function getMeta({
  link,
  signal,
  providerContext,
}: {
  link: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Info> {
  try {
    const html = await cxxxGetHtml(providerContext, link, {
      referer: `${BASE_URL}/`,
      signal,
    });
    const $ = providerContext.cheerio.load(html);
    const og = parseOgMeta($, link);
    const fullTitle = cleanText($("div.headline > h1").first().text() || og.title);
    const lastIdx = fullTitle.lastIndexOf(" - ");
    const rawTitle = lastIdx !== -1 ? fullTitle.slice(0, lastIdx) : fullTitle;
    const title = rawTitle.replace(/^-+\s*|\s*-+$/g, "").trim() || og.title;

    let tags: string[] = [];
    let cast: string[] = [];
    let synopsis = og.description;
    $("div.item").each((_: number, elem: any) => {
      const el = $(elem);
      const txt = el.text();
      if (txt.includes("Categories:")) {
        tags = el
          .find("a")
          .map((__: number, a: any) => cleanText($(a).text()))
          .get()
          .filter(Boolean);
      } else if (txt.includes("Models:")) {
        cast = el
          .find("a")
          .map((__: number, a: any) => cleanText($(a).text()))
          .get()
          .filter(Boolean);
      } else if (txt.includes("Description:")) {
        const desc = cleanText(el.find("em").text());
        if (desc) synopsis = desc;
      }
    });

    const rating = cleanText($("div.rating span").first().text());

    return makeMovieMeta({
      title,
      link,
      image: og.image,
      synopsis,
      tags: Array.from(new Set(tags)),
      cast: Array.from(new Set(cast)),
      rating: rating || undefined,
    });
  } catch (err) {
    throwProviderError("FreePornVideos", "meta", err);
  }
}
