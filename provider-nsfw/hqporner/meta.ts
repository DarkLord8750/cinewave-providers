import { cleanText, cxxxGetHtml, makeMovieMeta, parseOgMeta } from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Info, ProviderContext } from "../../providers/types";

const BASE = "https://hqporner.com";
const PROVIDER = "HQPorner";

function titleCase(str: string): string {
  return cleanText(str)
    .split(" ")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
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
    const title = titleCase($("header > h1").first().text() || og.title || "Video");
    return makeMovieMeta({ title, link, image: og.image, synopsis: og.description || title });
  } catch (err) {
    throwProviderError(PROVIDER, "getMeta", err);
  }
};
