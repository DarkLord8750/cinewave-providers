import {
  absUrl,
  cleanText,
  cxxxGet,
  cxxxGetJson,
  cxxxPost,
  dedupeCxxxPosts,
  getImgSrc,
  isCloudflareBlock,
  parseJsonSafe,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import { Post, ProviderContext, ProviderType } from "../../providers/types";

const BASE_URL = "https://archivebate.com";
const PROVIDER_NAME = "Archivebate";

function extractJsonObjectField(src: string, key: string): string | null {
  const at = src.indexOf(`"${key}":`);
  if (at < 0) return null;
  const open = src.indexOf("{", at);
  if (open < 0) return null;
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = open; i < src.length; i++) {
    const c = src[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === "\\") esc = true;
      else if (c === '"') inStr = false;
    } else if (c === '"') {
      inStr = true;
    } else if (c === "{") {
      depth++;
    } else if (c === "}") {
      depth--;
      if (depth === 0) return src.slice(open, i + 1);
    }
  }
  return null;
}

function buildCookieHeader(setCookie: string): string {
  if (!setCookie) return "";
  return setCookie
    .split(/,(?=\s*[^;=,\s]+=)/)
    .map((part) => part.split(";")[0].trim())
    .filter(Boolean)
    .join("; ");
}

function parseVideoCards($: any): Post[] {
  const posts: Post[] = [];
  $("section.video_item").each((_: number, el: any) => {
    const node = $(el);
    const link = absUrl(node.find('a[href*="/watch/"]').first().attr("href"), BASE_URL);
    if (!link) return;
    const model = cleanText(node.find('div.info a[href*="/profile/"]').first().text());
    const videoPoster = absUrl(node.find("video").first().attr("poster"), BASE_URL);
    const imgSrc = getImgSrc(node.find("img").first(), BASE_URL);
    const image = videoPoster || imgSrc;
    const title = model || `Video ${link.split("/").filter(Boolean).pop() || ""}`.trim();
    posts.push({ title, link, image });
  });
  return dedupeCxxxPosts(posts);
}

async function fetchLivewireGrid(
  pageUrl: string,
  providerContext: ProviderContext,
  signal?: AbortSignal,
): Promise<Post[]> {
  const res = await cxxxGet(providerContext, pageUrl, {
    referer: `${BASE_URL}/`,
    signal,
  });
  if (isCloudflareBlock(res.status, res.text)) {
    throw new Error("Cloudflare verification required for this source.");
  }
  if (res.status < 200 || res.status >= 400 || !res.text) return [];

  const $ = providerContext.cheerio.load(res.text);
  const directCards = parseVideoCards($);
  if (directCards.length > 0) return directCards;

  const csrf = $('meta[name="csrf-token"]').attr("content") || "";
  let initial = "";
  let method = "";
  $("[wire\\:initial-data]").each((_: number, el: any) => {
    const d = $(el).attr("wire:initial-data") || "";
    if (!initial && (d.includes('"home-videos"') || d.includes('"profile.model-videos"'))) {
      initial = d;
      method = $(el).attr("wire:init") || "";
    }
  });
  if (!initial) return [];

  const nameMatch = /"name":"([^"]+)"/.exec(initial);
  const compName = nameMatch ? nameMatch[1] : "";
  if (!compName) return [];
  if (!method) {
    method = compName.includes("profile") ? "load_profile_videos" : "loadVideos";
  }

  const fingerprint = extractJsonObjectField(initial, "fingerprint");
  const serverMemo = extractJsonObjectField(initial, "serverMemo");
  if (!fingerprint || !serverMemo) return [];

  const rnd = Math.random().toString(36).slice(2, 6) || "abcd";
  const body =
    `{"fingerprint":${fingerprint},"serverMemo":${serverMemo},` +
    `"updates":[{"type":"callMethod","payload":{"id":"${rnd}","method":"${method}","params":[]}}]}`;
  const cookie = buildCookieHeader(res.headers["set-cookie"] || "");

  const postRes = await cxxxPost(
    providerContext,
    `${BASE_URL}/livewire/message/${compName}`,
    body,
    {
      referer: pageUrl,
      cookie,
      signal,
      headers: {
        "Content-Type": "application/json",
        "X-CSRF-TOKEN": csrf,
        "X-Livewire": "true",
        "X-Requested-With": "XMLHttpRequest",
        Origin: BASE_URL,
        Accept: "text/html, application/xhtml+xml, application/json",
      },
    },
  );
  if (isCloudflareBlock(postRes.status, postRes.text)) {
    throw new Error("Cloudflare verification required for this source.");
  }
  const parsed = parseJsonSafe<any>(postRes.data ?? postRes.text);
  const effectHtml = typeof parsed?.effects?.html === "string" ? parsed.effects.html : "";
  if (!effectHtml) return [];
  const $grid = providerContext.cheerio.load(effectHtml);
  return parseVideoCards($grid);
}

export const getPosts = async function ({
  page,
  signal,
  providerContext,
}: Parameters<ProviderType["GetHomePosts"]>[0]): Promise<Post[]> {
  try {
    const p = Math.max(1, page || 1);
    const url = p <= 1 ? `${BASE_URL}/` : `${BASE_URL}/?page=${p}`;
    return await fetchLivewireGrid(url, providerContext, signal);
  } catch (err) {
    throwProviderError(PROVIDER_NAME, "getPosts", err);
  }
};

export const getSearchPosts = async function ({
  searchQuery,
  page,
  signal,
  providerContext,
}: Parameters<ProviderType["GetSearchPosts"]>[0]): Promise<Post[]> {
  try {
    if ((page || 1) > 1) return [];
    const q = encodeURIComponent(cleanText(searchQuery));
    if (!q) return [];
    const api = await cxxxGetJson<any>(
      providerContext,
      `${BASE_URL}/api/v1/search?query=${q}`,
      {
        referer: `${BASE_URL}/`,
        signal,
        headers: {
          "X-Requested-With": "XMLHttpRequest",
          Accept: "application/json, text/javascript, */*; q=0.01",
        },
      },
    );
    const names: string[] = [];
    const seen = new Set<string>();
    const rows = Array.isArray(api?.data) ? api.data : [];
    for (const row of rows) {
      const u = cleanText(row?.username);
      if (u && !seen.has(u)) {
        seen.add(u);
        names.push(u);
        if (names.length >= 3) break;
      }
    }
    const collected: Post[] = [];
    for (const nm of names) {
      const items = await fetchLivewireGrid(
        `${BASE_URL}/profile/${encodeURIComponent(nm)}`,
        providerContext,
        signal,
      );
      collected.push(...items);
    }
    return dedupeCxxxPosts(collected);
  } catch (err) {
    throwProviderError(PROVIDER_NAME, "getSearchPosts", err);
  }
};
