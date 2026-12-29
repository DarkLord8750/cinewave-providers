import { absUrl, cxxxGetHtml, handleCxxxStreamError } from "../cxxxCommon";
import { resolveCxxxEmbeds } from "../extractors/cxxxEmbeds";
import type { ProviderContext, Stream } from "../../providers/types";
import { BASE_URL } from "./posts";

export const getStream = async ({
  link,
  signal,
  providerContext,
}: {
  link: string;
  type?: string;
  signal?: AbortSignal;
  isDownload?: boolean;
  providerContext: ProviderContext;
}): Promise<Stream[]> => {
  try {
    const html = await cxxxGetHtml(providerContext, link, {
      referer: `${BASE_URL}/`,
      signal,
    });
    const $ = providerContext.cheerio.load(html);
    const urls: string[] = [];

    $("span > span > a").each((_: number, el: any) => {
      const href = absUrl($(el).attr("href"), link);
      if (href) urls.push(href);
    });

    $("iframe[src]").each((_: number, el: any) => {
      const src = absUrl($(el).attr("src"), link);
      if (src && !/google|facebook/i.test(src)) urls.push(src);
    });

    return await resolveCxxxEmbeds(
      urls,
      providerContext,
      link,
      signal,
      "Xmovies4u",
    );
  } catch (err) {
    handleCxxxStreamError("Xmovies4u", err);
  }
};
