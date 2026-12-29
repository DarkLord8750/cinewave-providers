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

function formEncode(data: Record<string, string>): string {
  return Object.entries(data)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join("&");
}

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
    const urls: string[] = [];

    const y1 = /var\s+YWRzMQo\s*=\s*'([^']+)'/.exec(html)?.[1];
    const y2 = /var\s+YWRzMg\s*=\s*'([^']+)'/.exec(html)?.[1];
    const y4 = /var\s+YWRzNA\s*=\s*'([^']+)'/.exec(html)?.[1];
    const y5 = /var\s+YWRzNQ\s*=\s*'([^']+)'/.exec(html)?.[1];
    const y6 = /var\s+YWRzNg\s*=\s*'([^']+)'/.exec(html)?.[1];
    const endpointPath =
      /url_source\s*=\s*YREdIr\s*\+\s*'([^']+)'/.exec(html)?.[1] ||
      "ri3123o235r/";

    if (y1 && y2 && y4 && y5 && y6) {
      try {
        const res = await cxxxPost(
          providerContext,
          `${BASE_URL}/${endpointPath.replace(/^\/+/, "")}`,
          formEncode({
            group: y2,
            part: "1",
            code: y4,
            code2: y5,
            code3: y6,
            value: y1,
            sound: "av",
          }),
          {
            referer: link,
            headers: {
              "Content-Type": "application/x-www-form-urlencoded",
              "X-Requested-With": "XMLHttpRequest",
            },
            signal,
          },
        );
        const parsed = parseJsonSafe<{ data?: unknown[] }>(res.data ?? res.text);
        if (Array.isArray(parsed?.data)) {
          for (const item of parsed.data) {
            const u = absUrl(String(item || "").trim(), BASE_URL);
            if (u) urls.push(u);
          }
        }
      } catch {
        // Fall through to iframes on page.
      }
    }

    $("iframe[src]").each((_: number, el: any) => {
      const src = absUrl($(el).attr("src"), link);
      if (src && !/google|facebook/i.test(src)) urls.push(src);
    });

    return await resolveCxxxEmbeds(
      urls,
      providerContext,
      `${BASE_URL}/`,
      signal,
      "JavMost",
    );
  } catch (err) {
    handleCxxxStreamError("JavMost", err);
  }
};
