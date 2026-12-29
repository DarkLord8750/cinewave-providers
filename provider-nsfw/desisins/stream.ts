import {
  absUrl,
  cxxxGetHtml,
  dedupeCxxxStreams,
  extractDirectMediaFromText,
  handleCxxxStreamError,
} from "../cxxxCommon";
import { resolveCxxxEmbeds } from "../extractors/cxxxEmbeds";
import type { ProviderContext, Stream } from "../../providers/types";
import { BASE_URL } from "./catalog";

export const getStream = async function ({
  link,
  signal,
  providerContext,
}: {
  link: string;
  type?: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
  isDownload?: boolean;
}): Promise<Stream[]> {
  try {
    if (!link) return [];
    const html = await cxxxGetHtml(providerContext, link, { referer: `${BASE_URL}/`, signal });
    const $ = providerContext.cheerio.load(html);
    const embeds: string[] = [];

    $('a[onclick^="itm"]').each((_: number, elem: any) => {
      const el = $(elem);
      if (/lulu/i.test(el.text())) {
        const onclick = String(el.attr("onclick") || "");
        const m = /docid=([a-zA-Z0-9]+)/.exec(onclick);
        if (m) embeds.push(`https://lulustream.com/e/${m[1]}`);
      }
    });

    if (embeds.length === 0) {
      $("iframe[src]").each((_: number, elem: any) => {
        const src = absUrl($(elem).attr("src"), link);
        if (src) embeds.push(src);
      });
    }

    const streams = await resolveCxxxEmbeds(
      embeds,
      providerContext,
      `${BASE_URL}/`,
      signal,
      "LuluStream",
    );
    if (streams.length > 0) return dedupeCxxxStreams(streams);

    return extractDirectMediaFromText(html, link, "Desisins", `${BASE_URL}/`);
  } catch (err) {
    handleCxxxStreamError("Desisins", err);
  }
};
