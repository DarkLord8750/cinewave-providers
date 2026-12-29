import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  makeMovieMeta,
  parseOgMeta,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Info, ProviderContext } from "../../providers/types";

const BASE_URL = "https://xnhau.im";

function findJsObjectBody(html: string, varName: string): string {
  const marker = `var ${varName} = {`;
  const start = html.indexOf(marker);
  if (start === -1) return "";
  const bodyStart = start + marker.length;
  const endSemi = html.indexOf("};", bodyStart);
  const endBrace = html.indexOf("}", bodyStart);
  const end =
    endSemi !== -1 && (endBrace === -1 || endSemi < endBrace)
      ? endSemi
      : endBrace;
  return end !== -1 ? html.slice(bodyStart, end) : "";
}

function extractJsVar(block: string, key: string): string {
  if (!block) return "";
  const re = new RegExp(`['"]?${key}['"]?\\s*:\\s*['"]?([^'",]+)['"]?`);
  const m = re.exec(block);
  return m?.[1] ? m[1].trim() : "";
}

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
    const flashvars = findJsObjectBody(html, "flashvars");
    const title =
      cleanText(extractJsVar(flashvars, "video_title")) ||
      cleanText($("head title").text().split(" - xNhau")[0]) ||
      og.title ||
      "Xnhau Video";
    const image = absUrl(
      og.image ||
        extractJsVar(flashvars, "preview_url2") ||
        extractJsVar(flashvars, "preview_url1") ||
        extractJsVar(flashvars, "preview_url"),
      BASE_URL,
    );
    const synopsis = cleanText(
      $('meta[name="description"]').attr("content") ||
        $('.info .item:contains("Mô tả:")')
          .text()
          .replace("Mô tả:", "") ||
        og.description ||
        title,
    );
    const tags: string[] = [];
    $('.info-content a[href^="/tags/"], .info-content a[href^="/the-loai/"]').each(
      (_: number, el: any) => {
        const t = cleanText($(el).text());
        if (t && !tags.includes(t)) tags.push(t);
      },
    );

    return makeMovieMeta({ title, link, image, synopsis, tags });
  } catch (err) {
    throwProviderError("Xnhau", "meta", err);
  }
};
