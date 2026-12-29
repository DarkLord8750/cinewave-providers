import {
  absUrl,
  cleanText,
  cxxxGetHtml,
  getImgSrc,
  parseOgMeta,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Info, Link, ProviderContext } from "../../providers/types";
import { cleanXPrimeTitle, getXPrimeBaseUrl } from "./posts";

const EXCLUDED_URL_PARTS = [
  "/tag/",
  "/category/",
  "/c/",
  "gdtot",
  "filepress",
  "dropgalaxy",
  "vglist.cv",
  "telegram",
  "t.me",
  "bit.ly",
  "snvhost.com",
];

const EXCLUDED_TEXT_PARTS = [
  "filepress",
  "gdtot",
  "dropgalaxy",
  "vglist",
  "telegram",
  "tutorial",
];

export function isExcludedUrl(url: string): boolean {
  const lower = String(url || "").toLowerCase();
  return EXCLUDED_URL_PARTS.some((p) => lower.includes(p));
}

export function isExcludedText(text: string): boolean {
  const lower = String(text || "").toLowerCase();
  return EXCLUDED_TEXT_PARTS.some((p) => lower.includes(p));
}

async function parseNexdriveEpisodes(
  url: string,
  providerContext: ProviderContext,
  signal?: AbortSignal,
): Promise<NonNullable<Link["directLinks"]>> {
  try {
    const html = await cxxxGetHtml(providerContext, url, {
      timeout: 10000,
      signal,
    });
    const $ = providerContext.cheerio.load(html);
    const out: NonNullable<Link["directLinks"]> = [];
    $("h3, h4, h5, h6").each((_: number, elem: any) => {
      const h = $(elem);
      const text = cleanText(h.text());
      if (!/episode|ep/i.test(text)) return;
      const numMatch = /\d+/.exec(text);
      if (!numMatch) return;
      const num = parseInt(numMatch[0], 10);
      const links: string[] = [];
      let sib = h.next();
      while (sib && sib.length > 0) {
        const tag = String(sib.prop("tagName") || "").toLowerCase();
        if (/^h[1-6]$/.test(tag)) break;
        sib.find("a[href]").each((__: number, aEl: any) => {
          const a = $(aEl);
          const href = absUrl(a.attr("href"), url);
          if (href && !isExcludedUrl(href) && !isExcludedText(a.text())) {
            links.push(href);
          }
        });
        sib = sib.next();
      }
      if (links.length > 0) {
        out.push({
          title: `Episode ${num}`,
          episodeNumber: num,
          link: Array.from(new Set(links)).join("|||"),
          type: "series",
        });
      }
    });
    return out;
  } catch {
    return [];
  }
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
    const baseUrl = await getXPrimeBaseUrl(providerContext, signal);
    const html = await cxxxGetHtml(providerContext, link, {
      referer: `${baseUrl}/`,
      signal,
    });
    const $ = providerContext.cheerio.load(html);
    const og = parseOgMeta($, link);
    const title = cleanXPrimeTitle(
      $('meta[property="og:title"]').attr("content") ||
        $("h1.entry-title, h1, head title").first().text() ||
        og.title ||
        "Video",
    );
    const poster =
      og.image ||
      getImgSrc(
        $(
          "div.entry-content img, .elementor-widget-theme-post-content img, article img",
        ).first(),
        link,
      );
    const synopsis = cleanText(
      $('meta[property="og:description"]').attr("content") ||
        $(
          "div.entry-content p, .elementor-widget-theme-post-content p",
        )
          .first()
          .text() ||
        og.description ||
        title,
    );

    const directLinks: NonNullable<Link["directLinks"]> = [];
    const headings: any[] = [];
    $("h2, h3, h4, h5, h6").each((_: number, el: any) => {
      const t = cleanText($(el).text());
      if (/episode|\bep\b|part|720p|1080p|480p|zip|pack/i.test(t)) {
        headings.push(el);
      }
    });

    for (let i = 0; i < headings.length; i++) {
      const h = $(headings[i]);
      const cleanName = cleanText(
        h
          .text()
          .replace(/To/g, "-")
          .replace(/^\s*⚡\s*|\s*⚡\s*$/g, ""),
      ) || `Episode ${i + 1}`;
      const epNumMatch = /(?:episode|ep\.?|part)\s*(\d+)/i.exec(cleanName);
      const epNum = epNumMatch ? parseInt(epNumMatch[1], 10) : i + 1;

      const links: string[] = [];
      let sib = h.next();
      while (sib && sib.length > 0) {
        const tag = String(sib.prop("tagName") || "").toLowerCase();
        if (/^h[1-6]$/.test(tag)) break;
        sib.find("a[href]").each((__: number, aEl: any) => {
          const href = absUrl($(aEl).attr("href"), link);
          if (href && !isExcludedUrl(href)) links.push(href);
        });
        sib = sib.next();
      }

      const singleEpLink = links.find(
        (l) => l.includes("genxfm") || l.includes("nexdrive"),
      );
      if (/single episode/i.test(cleanName) && singleEpLink) {
        const nested = await parseNexdriveEpisodes(
          singleEpLink,
          providerContext,
          signal,
        );
        if (nested.length > 0) {
          directLinks.push(...nested);
          continue;
        }
      }

      if (links.length > 0) {
        directLinks.push({
          title: cleanName,
          episodeNumber: epNum,
          link: Array.from(new Set(links)).join("|||"),
          type: "series",
        });
      }
    }

    if (directLinks.length === 0) {
      const btnLinks: string[] = [];
      $(
        "a.xp-download-btn, button.btn, a.btn, a.button, div.entry-content p a, .elementor-widget-theme-post-content a",
      ).each((_: number, el: any) => {
        const node = $(el);
        const tag = String(node.prop("tagName") || "").toLowerCase();
        const href = absUrl(
          tag === "a" ? node.attr("href") : node.closest("a").attr("href"),
          link,
        );
        const txt = cleanText(node.text());
        if (href && !isExcludedUrl(href) && txt && txt !== "XPrimehub") {
          btnLinks.push(href);
        }
      });
      if (btnLinks.length > 0) {
        directLinks.push({
          title: "Full Video",
          episodeNumber: 1,
          link: Array.from(new Set(btnLinks)).join("|||"),
          type: "movie",
        });
      }
    }

    return {
      title,
      image: poster,
      poster,
      synopsis,
      imdbId: "",
      type: directLinks.length > 1 ? "series" : "movie",
      linkList: [
        {
          title: directLinks.length > 1 ? "Episodes" : "Watch",
          directLinks,
        },
      ],
    };
  } catch (err) {
    throwProviderError("XPrimeHub", "meta", err);
  }
};
