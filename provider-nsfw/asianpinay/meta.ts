import { cleanText, cxxxGetHtml, makeMovieMeta, parseOgMeta } from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Info, ProviderContext } from "../../providers/types";
import { BASE_URL } from "./catalog";

export const getMeta = async function ({
  link,
  providerContext,
}: {
  link: string;
  provider?: string;
  providerContext: ProviderContext;
}): Promise<Info> {
  try {
    const html = await cxxxGetHtml(providerContext, link, { referer: `${BASE_URL}/` });
    const $ = providerContext.cheerio.load(html);
    const og = parseOgMeta($, link);
    const rawTitle = cleanText($("section h1").first().text()) || og.title || "Asianpinay";
    const title = rawTitle.charAt(0).toUpperCase() + rawTitle.slice(1);
    const synopsis =
      cleanText($(".video-description > p:nth-child(2)").text() || $(".video-description p").first().text()) ||
      og.description ||
      title;

    const tags: string[] = [];
    const cast: string[] = [];
    $("div").each((_: number, elem: any) => {
      const el = $(elem);
      const text = el.text();
      if (text.includes("Categories:") && el.children("div").length === 0) {
        el.find("a").each((__: number, a: any) => {
          const t = cleanText($(a).text());
          if (t && !tags.includes(t)) tags.push(t);
        });
      }
      if (text.includes("Models:") && el.children("div").length === 0) {
        el.find("a").each((__: number, a: any) => {
          const c = cleanText($(a).text());
          if (c && !cast.includes(c)) cast.push(c);
        });
      }
    });

    return makeMovieMeta({
      title,
      link,
      image: og.image,
      synopsis,
      tags,
      cast,
    });
  } catch (err) {
    throwProviderError("Asianpinay", "getMeta", err);
  }
};
