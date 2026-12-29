import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  makeMovieMeta,
  parseOgMeta,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Info, ProviderContext } from "../../providers/types";
import { BASE_URL } from "./posts";

export const getMeta = async ({
  link,
  signal,
  providerContext,
}: {
  link: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Info> => {
  try {
    const html = await cxxxGetHtml(providerContext, link, {
      referer: `${BASE_URL}/`,
      signal,
    });
    const $ = providerContext.cheerio.load(html);
    const og = parseOgMeta($, link);
    const title = cleanText(
      $("div.archive-title h1").first().text() ||
        og.title ||
        $("title").text().split(" - SupJav")[0],
    );
    const image =
      og.image || absUrl($("div.post-meta img").first().attr("src"), link);
    const synopsis = cleanText(
      $("div.post-meta h2").first().text() || og.description || title,
    );

    const tags: string[] = [];
    $("div.tags a, a[href*='/tag/'], a[href*='/category/']").each(
      (_: number, el: any) => {
        const t = cleanText($(el).text());
        if (t && !tags.includes(t)) tags.push(t);
      },
    );

    return makeMovieMeta({ title, link, image, synopsis, tags });
  } catch (err) {
    throwProviderError("SuperJav", "meta", err);
  }
};
