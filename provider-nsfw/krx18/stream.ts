import {
  absUrl,
  cxxxGetHtml,
  cxxxPost,
  handleCxxxStreamError,
  parseJsonSafe,
} from "../cxxxCommon";
import { resolveCxxxEmbeds } from "../extractors/cxxxEmbeds";
import type { ProviderContext, Stream } from "../../providers/types";
import { BASE_URL } from "./posts";

export const getStream = async ({
  link,
  signal,
  providerContext,
}: {
  link: string;
  type?: string;
  signal?: AbortSignal;
  isDownload?: boolean;
  providerContext: ProviderContext;
}): Promise<Stream[]> => {
  try {
    const html = await cxxxGetHtml(providerContext, link, {
      referer: `${BASE_URL}/`,
      signal,
    });
    const $ = providerContext.cheerio.load(html);

    const options: Array<{ post: string; nume: string; type: string }> = [];
    $("ul#playeroptionsul li").each((_: number, el: any) => {
      const li = $(el);
      const post = String(li.attr("data-post") || "").trim();
      const nume = String(li.attr("data-nume") || "").trim();
      const type = String(li.attr("data-type") || "").trim();
      if (post && nume && !nume.toLowerCase().includes("trailer")) {
        options.push({ post, nume, type });
      }
    });

    const embedUrls: string[] = [];
    await Promise.all(
      options.slice(0, 8).map(async ({ post, nume, type }) => {
        try {
          const body = [
            "action=doo_player_ajax",
            `post=${encodeURIComponent(post)}`,
            `nume=${encodeURIComponent(nume)}`,
            `type=${encodeURIComponent(type)}`,
          ].join("&");
          const res = await cxxxPost(
            providerContext,
            `${BASE_URL}/wp-admin/admin-ajax.php`,
            body,
            {
              referer: `${BASE_URL}/`,
              headers: {
                "Content-Type": "application/x-www-form-urlencoded",
                "X-Requested-With": "XMLHttpRequest",
              },
              signal,
            },
          );
          const parsed = parseJsonSafe<{ embed_url?: string }>(
            res.data ?? res.text,
          );
          const embed = absUrl(parsed?.embed_url || "", BASE_URL);
          if (embed) embedUrls.push(embed);
        } catch {
          // Continue with remaining options.
        }
      }),
    );

    $("iframe[src]").each((_: number, el: any) => {
      const src = absUrl($(el).attr("src"), link);
      if (src && !/google|facebook/i.test(src)) embedUrls.push(src);
    });

    // Note: PlayKrx18 (play.playkrx18.site) uses OpenSSL Salted__ AES-256-CBC + MD5,
    // which cannot use Node crypto or npm libraries in the CineWave sandbox.
    // Non-encrypted embeds and direct media links are resolved normally below.
    return await resolveCxxxEmbeds(
      embedUrls,
      providerContext,
      `${BASE_URL}/`,
      signal,
      "KRX18",
    );
  } catch (err) {
    handleCxxxStreamError("KRX18", err);
  }
};
