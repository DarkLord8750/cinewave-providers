import { absUrl, cleanText, cxxxGetHtml, makeMovieMeta } from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Info, ProviderContext } from "../../providers/types";

const BASE_URL = "https://en.paradisehill.cc";

function extractVideoList(html: string): string[] {
  const urls: string[] = [];
  const start = html.indexOf("videoList = [");
  if (start === -1) return urls;
  const end = html.indexOf("];", start);
  const block = end !== -1 ? html.slice(start, end) : html.slice(start);
  const re = /"src"\s*:\s*"([^"]+?\.mp4[^"]*)"/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(block)) !== null) {
    const u = absUrl(m[1].replace(/\\\//g, "/").replace(/\\/g, ""), BASE_URL);
    if (u && !urls.includes(u)) urls.push(u);
  }
  return urls;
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
    const title = cleanText($("h1.title-inside").text()) || "Paradisehill";
    const image = absUrl($("img[itemprop=thumbnailUrl]").attr("src"), BASE_URL);
    const synopsis = cleanText(
      $("div.opisanie span[itemprop=description]").text() || title,
    );
    const tags: string[] = [];
    $("div.opisanie span[itemprop=genre] a").each((_: number, el: any) => {
      const t = cleanText($(el).text());
      if (t && !tags.includes(t)) tags.push(t);
    });
    const cast: string[] = [];
    $("div.opisanie p:contains('Actors:') a").each((_: number, el: any) => {
      const a = cleanText($(el).text());
      if (a && !cast.includes(a)) cast.push(a);
    });

    const episodes = extractVideoList(html);
    if (episodes.length === 0) {
      return makeMovieMeta({
        title,
        link,
        image,
        synopsis,
        tags,
        cast,
      });
    }

    if (episodes.length === 1) {
      return makeMovieMeta({
        title,
        link: episodes[0],
        image,
        synopsis,
        tags,
        cast,
      });
    }

    return {
      title,
      synopsis,
      image,
      poster: image,
      imdbId: "",
      type: "series",
      ...(tags.length > 0 ? { tags } : {}),
      ...(cast.length > 0 ? { cast } : {}),
      linkList: [
        {
          title: "Episodes",
          directLinks: episodes.map((epUrl, idx) => ({
            title: `Episode ${idx + 1}`,
            episodeNumber: idx + 1,
            link: epUrl,
            type: "series" as const,
          })),
        },
      ],
    };
  } catch (err) {
    throwProviderError("Paradisehill", "meta", err);
  }
};
