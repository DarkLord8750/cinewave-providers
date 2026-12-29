import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  getImgSrc,
  makeMovieMeta,
  parseOgMeta,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Info, ProviderContext } from "../../providers/types";

const BASE_URL = "https://haho.moe";

export async function getMeta({
  link,
  signal,
  providerContext,
}: {
  link: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Info> {
  try {
    const html = await cxxxGetHtml(providerContext, link, {
      referer: `${BASE_URL}/`,
      cookie: "loop-view=thumb",
      signal,
    });
    const $ = providerContext.cheerio.load(html);
    const og = parseOgMeta($, link);
    const title = cleanText(
      $("header.entry-header > h1.mb-3").first().text() || og.title,
    );
    const poster =
      getImgSrc($("img.cover-image").first(), BASE_URL) || og.image;
    const synopsis =
      cleanText($(".entry-description > .card-body").first().text()) ||
      og.description;
    const tags = Array.from(
      new Set(
        $("li.genre.meta-data > span.value")
          .map((_: number, el: any) => cleanText($(el).text()))
          .get()
          .filter(Boolean),
      ),
    );

    const episodes: {
      episodeNumber: number;
      title: string;
      link: string;
      type: "series";
      image?: string;
      description?: string;
    }[] = [];

    $('li[class*="episode"] > a').each((idx: number, elem: any) => {
      const el = $(elem);
      const href = absUrl(el.attr("href"), BASE_URL);
      if (!href) return;
      const epTitle = cleanText(el.find(".episode-title").text());
      const epSlug = cleanText(el.find("div.episode-slug").text());
      const name =
        !epTitle || /no title/i.test(epTitle)
          ? epSlug || `Episode ${idx + 1}`
          : epTitle;
      const image = getImgSrc(el.find("img").first(), BASE_URL);
      const desc = cleanText(el.attr("data-content"));
      episodes.push({
        episodeNumber: idx + 1,
        title: name,
        link: href,
        type: "series",
        ...(image ? { image } : {}),
        ...(desc ? { description: desc } : {}),
      });
    });

    if (episodes.length === 0) {
      return makeMovieMeta({
        title,
        link,
        image: poster,
        synopsis,
        tags,
      });
    }

    return {
      title,
      synopsis,
      image: poster,
      ...(poster ? { poster } : {}),
      imdbId: "",
      type: "series",
      isAnime: true,
      ...(tags.length > 0 ? { tags: tags.slice(0, 15) } : {}),
      webUrl: link,
      linkList: [
        {
          title: "Episodes",
          directLinks: episodes,
        },
      ],
    };
  } catch (err) {
    throwProviderError("Haho.moe", "meta", err);
  }
}
