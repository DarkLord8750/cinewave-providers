import { getPage } from "./request";
import { ProviderContext, Stream } from "../types";
import { hubcloudExtractor } from "../extractors/hubcloud";
import { zcloudExtractor } from "../extractors/zcloud";
import { gdflixExtractor } from "../extractors/gdflix";
import { throwProviderError } from "../providerErrors";

const headers = {Accept: "text/html,application/xhtml+xml,*/*;q=0.8"};

async function extractZCloud4KBox(
  boxUrl: string,
  axios: any,
  cheerio: any,
  signal?: AbortSignal,
): Promise<Stream[]> {
  const out: Stream[] = [];
  const seen = new Set<string>();
  try {
    const res1 = await axios.get(boxUrl, {
      headers: { ...headers, Referer: boxUrl },
      signal,
      timeout: 12000,
    });
    const html1 = typeof res1?.data === "string" ? res1.data : "";
    const $1 = cheerio.load(html1);
    const step2Href = $1("#downloadBtn").attr("href") || "";
    if (!step2Href) return out;
    const originMatch = /^(https?:\/\/[^/]+)/i.exec(boxUrl);
    const origin = originMatch ? originMatch[1] : "https://zee4k.lol";
    const step2Url = /^https?:\/\//i.test(step2Href)
      ? step2Href
      : `${origin}${step2Href.startsWith("/") ? "" : "/"}${step2Href}`;
    const res2 = await axios.get(step2Url, {
      headers: { ...headers, Referer: boxUrl },
      signal,
      timeout: 12000,
    });
    const html2 = typeof res2?.data === "string" ? res2.data : "";
    const $2 = cheerio.load(html2);
    $2("a[href]").each((_: any, el: any) => {
      const href = String($2(el).attr("href") || "").trim();
      const label = String($2(el).text() || "").replace(/\s+/g, " ").trim();
      if (!/^https?:\/\//i.test(href) || seen.has(href)) return;
      if (/r2\.cloudflarestorage\.com|fsl|workers\.dev/i.test(href)) {
        seen.add(href);
        out.push({
          server: label.replace(/^Download\s*\[?|\]$/g, "").trim() || "FSLv2",
          link: href,
          type: /\.m3u8(\?|#|$)/i.test(href) ? "m3u8" : /\.mp4(\?|#|$)/i.test(href) ? "mp4" : "mkv",
        });
      } else if (/pixeldrain\.(?:com|dev)\/u\/([a-zA-Z0-9]+)/i.test(href)) {
        const id = /pixeldrain\.(?:com|dev)\/u\/([a-zA-Z0-9]+)/i.exec(href)?.[1];
        const base = /^(https?:\/\/[^/]+)/i.exec(href)?.[1] || "https://pixeldrain.dev";
        const direct = id ? `${base}/api/file/${id}?download` : "";
        if (direct && !seen.has(direct)) {
          seen.add(direct);
          out.push({ server: "PixelDrain", link: direct, type: "mkv" });
        }
      }
    });
  } catch (err) {
    console.warn("zee4k box extraction error:", (err as any)?.message || err);
  }
  return out;
}

export async function getStream({
  link,
  type,
  signal,
  providerContext,
  isDownload,
}: {
  link: string;
  type: string;
  signal: AbortSignal;
  providerContext: ProviderContext;
  isDownload?: boolean;
}) {
  const { axios, cheerio, commonHeaders, openWebView } = providerContext;
  try {
    const streamLinks: Stream[] = [];
    console.log("dotlink", link);

    if (link.includes("gdflix")) {
      return await gdflixExtractor(
        link,
        signal,
        axios,
        cheerio,
        commonHeaders,
        providerContext,
      );
    }

    if (
      type === "movie" ||
      link.includes("nexdrive") ||
      link.includes("vega-city") ||
      link.includes("dotlink") ||
      link.includes("multicloud")
    ) {
      // vlink
      const dotlinkText = (await getPage(link, providerContext, signal)).data;

      const vlink =
        dotlinkText.match(/<a\s+href="([^"]*cloud\.[^"]*)"/i) ||
        dotlinkText.match(/<a\s+[^>]*href="([^"]*\/box\/[^"]*)"/i) ||
        dotlinkText.match(/<a\s+[^>]*href="(https?:\/\/[^"]*)"[^>]*>[^<]*(?:HubCloud|ZCloud4K)[^<]*<\/a>/i) ||
        [];
      console.log("vLink", vlink[1]);
      if (vlink[1]) {
        link = vlink[1];
      }

      if (/\/box\/[a-zA-Z0-9]+/i.test(link)) {
        const boxStreams = await extractZCloud4KBox(link, axios, cheerio, signal);
        if (boxStreams.length > 0) {
          streamLinks.push(...boxStreams);
        }
      }

      // filepress link
      try {
        const $ = cheerio.load(dotlinkText);
        const filepressLink = $(
          '.btn.btn-sm.btn-outline[style="background:linear-gradient(135deg,rgb(252,185,0) 0%,rgb(0,0,0)); color: #fdf8f2;"]',
        )
          .parent()
          .attr("href");
        // console.log('filepressLink', filepressLink);
        const filepressID = filepressLink?.split("/").pop();
        const filepressBaseUrl = filepressLink
          ?.split("/")
          .slice(0, -2)
          .join("/");
        // console.log('filepressID', filepressID);
        // console.log('filepressBaseUrl', filepressBaseUrl);
        const filepressTokenRes = await axios.post(
          filepressBaseUrl + "/api/file/downlaod/",
          {
            id: filepressID,
            method: "indexDownlaod",
            captchaValue: null,
          },
          {
            headers: {
              "Content-Type": "application/json",
              Referer: filepressBaseUrl,
            },
          },
        );
        // console.log('filepressTokenRes', filepressTokenRes.data);
        if (filepressTokenRes.data?.status) {
          const filepressToken = filepressTokenRes.data?.data;
          const filepressStreamLink = await axios.post(
            filepressBaseUrl + "/api/file/downlaod2/",
            {
              id: filepressToken,
              method: "indexDownlaod",
              captchaValue: null,
            },
            {
              headers: {
                "Content-Type": "application/json",
                Referer: filepressBaseUrl,
              },
            },
          );
          // console.log('filepressStreamLink', filepressStreamLink.data);
          const fileUrl = filepressStreamLink.data?.data?.[0];
          if (typeof fileUrl === "string" && /^https?:\/\//i.test(fileUrl)) {
            streamLinks.push({ server: "filepress", link: fileUrl, type: "mkv" });
          }
        }
      } catch (error) {
        console.log("filepress error: ");
        // console.error(error);
      }
    }

    if (streamLinks.length > 0 && /\/box\/[a-zA-Z0-9]+/i.test(link)) {
      return streamLinks;
    }

    let hubStreams;
    try {
      if (link.includes("zcloud")) {
        hubStreams = await zcloudExtractor(
          link,
          signal,
          axios,
          cheerio,
          headers,
          providerContext,
        );
      } else {
        hubStreams = await hubcloudExtractor(
          link,
          signal,
          axios,
          cheerio,
          headers,
          providerContext,
          isDownload,
          "zeefliz",
        );
      }
    } catch (error) {
      if (signal?.aborted || streamLinks.length === 0) throw error;
      return streamLinks;
    }

    if (Array.isArray(hubStreams) && hubStreams.length > 0) {
      streamLinks.push(...hubStreams);
      return streamLinks;
    }

    return streamLinks;
  } catch (error: any) {
    throwProviderError("ZeeFliz", "stream", error);
  }
}
