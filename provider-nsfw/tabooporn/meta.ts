import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  makeMovieMeta,
  parseOgMeta,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Info, ProviderContext } from "../../providers/types";

const BASE_URL = "https://tabooporn.to";

function jsonField(ld: string, field: string): string {
  const re = new RegExp(`"${field}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"`);
  const m = re.exec(ld);
  return m?.[1]
    ? m[1].replace(/\\\//g, "/").replace(/\\"/g, '"').trim()
    : "";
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
    const ld = $('script[type="application/ld+json"]').first().html() || "";
    const og = parseOgMeta($, link);
    const title =
      cleanText(jsonField(ld, "name")) ||
      cleanText($("h1").first().text()) ||
      og.title ||
      "Tabooporn";
    const image = absUrl(
      jsonField(ld, "thumbnailUrl") || og.image,
      BASE_URL,
    );
    const synopsis = cleanText(
      jsonField(ld, "description") || og.description || title,
    );
    const tags: string[] = [];
    const seen = new Set<string>();
    $('[class*="categor"] a, a[href*="/categories/"]').each(
      (_: number, el: any) => {
        const t = cleanText($(el).text());
        if (t && t.length < 40 && !seen.has(t)) {
          seen.add(t);
          tags.push(t);
        }
      },
    );
    return makeMovieMeta({ title, link, image, synopsis, tags });
  } catch (err) {
    throwProviderError("Tabooporn", "meta", err);
  }
};
