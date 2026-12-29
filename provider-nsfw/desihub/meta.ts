import { cleanText, cxxxGetHtml, makeMovieMeta } from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Info, ProviderContext } from "../../providers/types";
import { BASE_URL } from "./catalog";
import { unwrapNextImage } from "./posts";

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
    const rawTitle =
      $('meta[property="og:title"]').attr("content") ||
      $("h1").first().text() ||
      $("h2").first().text() ||
      $("title").first().text().split(" - ")[0];
    const title = cleanText(rawTitle) || "Video";
    const image =
      $('meta[property="og:image"]').attr("content")?.trim() ||
      unwrapNextImage($("img[alt]").first().attr("src"), link);
    const synopsis = cleanText(
      $('meta[property="og:description"]').attr("content") ||
        $('meta[name="description"]').attr("content") ||
        title,
    );
    const tags: string[] = [];
    const seen = new Set<string>();
    $('a[href*="/category/"]').each((_: number, el: any) => {
      const t = cleanText($(el).text());
      if (t && !seen.has(t)) {
        seen.add(t);
        tags.push(t);
      }
    });
    return makeMovieMeta({ title, link, image, synopsis, tags });
  } catch (err) {
    throwProviderError("Desihub", "getMeta", err);
  }
};
