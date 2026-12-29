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
    const urls: string[] = [];

    const embedRe =
      /https?:\/\/[a-z0-9.-]*(?:streamtape|voe|dood|mixdrop|netu|streamwish|filemoon|hglink)[a-z0-9.-]*\.[a-z]{2,10}\/e\/[A-Za-z0-9]+/gi;
    let m: RegExpExecArray | null;
    while ((m = embedRe.exec(html)) !== null) {
      urls.push(m[0]);
    }

    const $ = providerContext.cheerio.load(html);
    $("iframe[src]").each((_: number, el: any) => {
      const src = absUrl($(el).attr("src"), link);
      if (src && !/google|facebook/i.test(src) && !src.endsWith(".mp4")) {
        urls.push(src);
      }
    });

    return await resolveCxxxEmbeds(
      urls,
      providerContext,
      `${BASE_URL}/`,
      signal,
      "Javx",
    );
  } catch (err) {
    handleCxxxStreamError("Javx", err);
  }
};
