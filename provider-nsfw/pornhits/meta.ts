import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  makeMovieMeta,
  parseOgMeta,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Info, ProviderContext } from "../../providers/types";

const BASE = "https://www.pornhits.com";
const PROVIDER = "PornHits";

export const getMeta = async function ({
  link,
  providerContext,
}: {
  link: string;
  providerContext: ProviderContext;
}): Promise<Info> {
  try {
    const html = await cxxxGetHtml(providerContext, link, { referer: `${BASE}/` });
    const $ = providerContext.cheerio.load(html);
    const og = parseOgMeta($, link);
    const title = cleanText(
      $(
        "section.video-holder div.video-info div.info-holder article#tab_video_info.tab-content div.headline h1",
      )
        .first()
        .text() ||
        og.title ||
        "Video",
    );
    const schemaThumbMatch = /thumbnailUrl["']?\s*:\s*["']?([^"',}]+)/i.exec(html);
    const image = absUrl(schemaThumbMatch?.[1] || og.image, link);
    const tags: string[] = [];
    const seen = new Set<string>();
    $(
      "section.video-holder div.video-info div.info-holder article#tab_video_info.tab-content div.block-details div.info h3.item a",
    ).each((_: number, elem: any) => {
      const t = cleanText($(elem).text());
      if (t && !seen.has(t)) {
        seen.add(t);
        tags.push(t);
      }
    });
    return makeMovieMeta({ title, link, image, synopsis: og.description || title, tags });
  } catch (err) {
    throwProviderError(PROVIDER, "getMeta", err);
  }
};
