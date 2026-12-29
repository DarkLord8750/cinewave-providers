import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  makeMovieMeta,
  parseOgMeta,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Info, ProviderContext } from "../../providers/types";
import { BASE_URL } from "./catalog";

function isValidLink(href: string | undefined): boolean {
  const h = String(href || "").trim().toLowerCase();
  if (!h.startsWith("http")) return false;
  const invalid = [
    "/category/",
    "/tag/",
    "/author/",
    "/page/",
    "wp-login",
    "wp-admin",
    "facebook.com",
    "twitter.com",
    "instagram.com",
    "telegram.me",
    "t.me",
    "whatsapp.com",
    "#",
    "javascript:",
  ];
  return !invalid.some((bad) => h.includes(bad));
}

function addToMap(map: Map<number, string[]>, epNum: number, href: string): void {
  if (!isValidLink(href)) return;
  const list = map.get(epNum) || [];
  if (!list.includes(href)) list.push(href);
  map.set(epNum, list);
}

function parseEpisodesIntoMap($: any, baseUrl: string, map: Map<number, string[]>): void {
  const epRegex = /(?:Episode|Ep\.?|Part|EP)\s*(\d+)/i;

  // Approach 1: headings containing episode keywords
  const headings = $("h1, h2, h3, h4, h5, h6").filter((_: number, elem: any) => {
    const txt = cleanText($(elem).text());
    return /Episode|Ep\.|\b(?:EP|Part)\s*\d+/i.test(txt);
  });

  if (headings.length > 0) {
    headings.each((idx: number, elem: any) => {
      const h = $(elem);
      const m = epRegex.exec(h.text());
      const epNum = m ? parseInt(m[1], 10) : idx + 1;
      h.find("a[href]").each((__: number, a: any) => addToMap(map, epNum, absUrl($(a).attr("href"), baseUrl)));
      let sib = h.next();
      while (sib.length > 0) {
        const tag = String(sib.prop("tagName") || "").toLowerCase();
        const stxt = cleanText(sib.text());
        if (/^h[1-6]$/.test(tag) && /Episode|Ep\.|\b(?:EP|Part)\s*\d+/i.test(stxt)) break;
        sib.find("a[href]").each((__: number, a: any) => addToMap(map, epNum, absUrl($(a).attr("href"), baseUrl)));
        sib = sib.next();
      }
    });
  }

  // Approach 2: <p> or <div> blocks labeled with Episode
  if (map.size === 0) {
    const blocks = $("div.entry-content p, div.entry-content div").filter((_: number, elem: any) => {
      const el = $(elem);
      const own = cleanText(el.clone().children().remove().end().text());
      const candidate = own || cleanText(el.text());
      return /^(?:Watch\s+Online\s+|Download\s+)?(?:Episode|Ep\.?|Part|EP)\s*\d+/i.test(candidate);
    });
    blocks.each((idx: number, elem: any) => {
      const b = $(elem);
      const m = epRegex.exec(b.text());
      const epNum = m ? parseInt(m[1], 10) : idx + 1;
      b.find("a[href]").each((__: number, a: any) => addToMap(map, epNum, absUrl($(a).attr("href"), baseUrl)));
      let sib = b.next();
      while (sib.length > 0) {
        const stxt = cleanText(sib.text());
        if (/^(?:Watch\s+Online\s+|Download\s+)?(?:Episode|Ep\.?|Part|EP)\s*\d+/i.test(stxt)) break;
        sib.find("a[href]").each((__: number, a: any) => addToMap(map, epNum, absUrl($(a).attr("href"), baseUrl)));
        sib = sib.next();
      }
    });
  }

  // Approach 3: individually labeled <a> tags
  if (map.size === 0) {
    $("div.entry-content a[href]").each((_: number, elem: any) => {
      const a = $(elem);
      const m = epRegex.exec(cleanText(a.text()));
      if (m) {
        addToMap(map, parseInt(m[1], 10), absUrl(a.attr("href"), baseUrl));
      }
    });
  }
}

export const getMeta = async function ({
  link,
  providerContext,
}: {
  link: string;
  provider?: string;
  providerContext: ProviderContext;
}): Promise<Info> {
  try {
    const html = await cxxxGetHtml(providerContext, link, {
      referer: `${BASE_URL}/`,
      timeout: 20000,
    });
    const $ = providerContext.cheerio.load(html);
    const og = parseOgMeta($, link);
    const title = cleanText(og.title.split(" - Happy2Hub")[0]) || "Happy2hub";
    const episodeMap = new Map<number, string[]>();

    parseEpisodesIntoMap($, link, episodeMap);

    // Check up to 4 candidate intermediate/download pages
    const candidates: string[] = [];
    const seen = new Set<string>();
    $("div.entry-content a[href]").each((_: number, elem: any) => {
      const a = $(elem);
      const href = absUrl(a.attr("href"), link);
      if (!isValidLink(href) || href.toLowerCase() === link.toLowerCase()) return;
      const txt = cleanText(a.text());
      const cls = String(a.attr("class") || "");
      const isCandidate =
        /download|links|drive/i.test(href) ||
        /download|watch online|click here/i.test(txt) ||
        /\bbtn\b|\bbutton\b/i.test(cls) ||
        a.parent().is("p");
      if (isCandidate && !seen.has(href)) {
        seen.add(href);
        candidates.push(href);
      }
    });

    for (const candidate of candidates.slice(0, 4)) {
      try {
        const subHtml = await cxxxGetHtml(providerContext, candidate, {
          referer: link,
          timeout: 15000,
        });
        const sub$ = providerContext.cheerio.load(subHtml);
        parseEpisodesIntoMap(sub$, candidate, episodeMap);
      } catch {
        // Ignore unreachable intermediate pages.
      }
    }

    const sortedKeys = Array.from(episodeMap.keys()).sort((a, b) => a - b);
    const episodes = sortedKeys
      .map((epNum) => {
        const links = (episodeMap.get(epNum) || []).filter(isValidLink);
        if (links.length === 0) return null;
        return {
          title: `Episode ${epNum}`,
          link: links.join(","),
          type: "series" as const,
          episodeNumber: epNum,
          ...(og.image ? { image: og.image } : {}),
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    if (episodes.length > 0) {
      return {
        title,
        synopsis: og.description || title,
        image: og.image,
        ...(og.image ? { poster: og.image } : {}),
        imdbId: "",
        type: "series",
        linkList: [{ title: "Episodes", directLinks: episodes }],
      };
    }

    const allLinks: string[] = [];
    $("div.entry-content a[href]").each((_: number, elem: any) => {
      const h = absUrl($(elem).attr("href"), link);
      if (isValidLink(h) && !allLinks.includes(h)) allLinks.push(h);
    });
    if (allLinks.length > 0) {
      return makeMovieMeta({
        title,
        link: allLinks.join(","),
        image: og.image,
        synopsis: og.description,
      });
    }

    return makeMovieMeta({
      title,
      link,
      image: og.image,
      synopsis: og.description,
    });
  } catch (err) {
    throwProviderError("Happy2hub", "getMeta", err);
  }
};
