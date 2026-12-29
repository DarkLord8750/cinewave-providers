import {
  absUrl,
  cleanText,
  cxxxGet,
  cxxxGetHtml,
  makeMovieMeta,
  parseOgMeta,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Info, ProviderContext } from "../../providers/types";

const BASE = "https://fullporner.com";
const PROVIDER = "FullPorner";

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
      $("div.video-block div.single-video-left div.single-video-title h2").first().text() ||
        og.title ||
        "Video",
    );

    let image = og.image;
    const iframeSrc = absUrl(
      $("div.video-block div.single-video-left div.single-video iframe").first().attr("src") || "",
      link,
    );
    if (iframeSrc) {
      try {
        const iframeRes = await cxxxGet(providerContext, iframeSrc, { referer: link });
        const idMatch = /var\s+id\s*=\s*"([^"]+)"/.exec(iframeRes.text || "");
        if (idMatch) {
          const ptRes = await cxxxGet(
            providerContext,
            `https://www.porntrex.com/embed/${idMatch[1]}`,
            { referer: iframeSrc },
          );
          const previewMatch = /preview_url:\s*'([^']+)'/.exec(ptRes.text || "");
          if (previewMatch) {
            const candidate = absUrl(previewMatch[1], "https://www.porntrex.com/");
            if (candidate) image = candidate;
          }
        }
      } catch {
        // Keep OG image fallback.
      }
    }

    const tags: string[] = [];
    const seenTags = new Set<string>();
    $("div.video-block div.single-video-left div.single-video-title p.tag-link span a").each(
      (_: number, elem: any) => {
        const t = cleanText($(elem).text());
        if (t && !seenTags.has(t)) {
          seenTags.add(t);
          tags.push(t);
        }
      },
    );

    const cast: string[] = [];
    const seenCast = new Set<string>();
    $("div.video-block div.single-video-left div.single-video-info-content p a").each(
      (_: number, elem: any) => {
        const name = cleanText($(elem).text());
        if (name && !seenCast.has(name)) {
          seenCast.add(name);
          cast.push(name);
        }
      },
    );

    return makeMovieMeta({ title, link, image, synopsis: og.description || title, tags, cast });
  } catch (err) {
    throwProviderError(PROVIDER, "getMeta", err);
  }
};
