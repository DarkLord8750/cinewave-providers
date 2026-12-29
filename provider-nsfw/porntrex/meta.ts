import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  makeMovieMeta,
  parseOgMeta,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Info, ProviderContext } from "../../providers/types";

const BASE = "https://www.porntrex.com";
const PROVIDER = "Porntrex";

function pickFlashvar(html: string, key: string): string {
  const re = new RegExp(`${key}\\s*[:=]\\s*['"]([^'"]+)['"]`, "i");
  const m = re.exec(html);
  return m ? m[1] : "";
}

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
    const scriptText = $("script")
      .toArray()
      .map((el: any) => $(el).html() || "")
      .find((t: string) => t.includes("var flashvars")) || html;

    const title = cleanText(pickFlashvar(scriptText, "video_title") || og.title || "Video");
    const image = absUrl(pickFlashvar(scriptText, "preview_url") || og.image, link);
    const rawTags = pickFlashvar(scriptText, "video_tags");
    const tags = rawTags
      ? rawTags
          .split(",")
          .map((t) => cleanText(t.replace(/-/g, " ")))
          .filter((t) => t && !/^\d+$/.test(t))
      : [];

    return makeMovieMeta({ title, link, image, synopsis: og.description || title, tags });
  } catch (err) {
    throwProviderError(PROVIDER, "getMeta", err);
  }
};
