import {
  cleanText,
  cxxxGetHtml,
  makeMovieMeta,
  parseOgMeta,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Info, ProviderContext } from "../../providers/types";

const BASE_URL = "https://www.freeuseporn.com";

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
    const id = /\/video\/(\d+)/.exec(link)?.[1] || "";
    const image =
      og.image || (id ? `${BASE_URL}/media/videos/tmb/${id}/default.jpg` : "");
    const tags = Array.from(
      new Set(
        $("a[href*='/videos/'], a[rel='tag']")
          .map((_: number, el: any) => cleanText($(el).text()))
          .get()
          .filter((t: string) => t.length > 0 && t.length <= 30),
      ),
    );

    return makeMovieMeta({
      title: og.title || "Video",
      link,
      image,
      synopsis: og.description,
      tags,
    });
  } catch (err) {
    throwProviderError("Freeuseporn", "meta", err);
  }
}
