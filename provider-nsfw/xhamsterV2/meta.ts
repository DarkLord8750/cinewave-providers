import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  makeMovieMeta,
  parseJsonSafe,
  parseOgMeta,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Info, ProviderContext } from "../../providers/types";

const BASE = "https://vi.xhspot.com";
const PROVIDER = "xHamster V2";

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
    const raw = ($("script#initials-script").html() || "")
      .trim()
      .replace(/^window\.initials\s*=\s*/, "")
      .replace(/;\s*$/, "");
    const initials = parseJsonSafe<any>(raw);
    const og = parseOgMeta($, link);

    const title = cleanText(
      initials?.videoEntity?.title ||
        og.title ||
        $("title").first().text().split("|")[0] ||
        "Video",
    );
    const synopsis = cleanText(
      initials?.videoEntity?.description ||
        $("div.video-description p[itemprop=description]").first().text() ||
        og.description,
    );
    const image = absUrl(
      initials?.xplayerSettings?.poster?.url ||
        initials?.videoEntity?.thumbBig ||
        og.image,
      link,
    );
    const tags: string[] = [];
    const seen = new Set<string>();
    const jsonTags = initials?.videoTagsComponent?.tags;
    if (Array.isArray(jsonTags)) {
      for (const t of jsonTags) {
        const name = cleanText(t?.name);
        if (name && !seen.has(name)) {
          seen.add(name);
          tags.push(name);
        }
      }
    }
    if (tags.length === 0) {
      $("section[data-role=video-tags] a.item").each((_: number, elem: any) => {
        const name = cleanText($(elem).text());
        if (name && !seen.has(name)) {
          seen.add(name);
          tags.push(name);
        }
      });
    }

    return makeMovieMeta({ title, link, image, synopsis, tags });
  } catch (err) {
    throwProviderError(PROVIDER, "getMeta", err);
  }
};
