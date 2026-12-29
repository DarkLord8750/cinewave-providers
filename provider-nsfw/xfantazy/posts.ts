import {
  absUrl,
  cleanText,
  cxxxGet,
  dedupeCxxxPosts,
  isCloudflareBlock,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Post, ProviderContext } from "../../providers/types";

const BASE_URL = "https://xfantazy.com";

function randomToken(): string {
  const chars =
    "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let out = "";
  for (let i = 0; i < 16; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function unescapeStr(value: string): string {
  if (!value.includes("\\")) return value;
  return value.replace(
    /\\(?:u([0-9a-fA-F]{4})|([nrt"\\/]))/g,
    (_, hex: string, ch: string) => {
      if (hex) return String.fromCharCode(parseInt(hex, 16));
      if (ch === "n" || ch === "r" || ch === "t") return " ";
      return ch;
    },
  );
}

function firstMatch(text: string, re: RegExp): string {
  const m = re.exec(text);
  return m?.[1] || "";
}

async function fetchPayload(
  providerContext: ProviderContext,
  path: string,
  query: string,
  signal?: AbortSignal,
): Promise<string> {
  const base = path ? `${BASE_URL}/${path}` : `${BASE_URL}/`;
  const rscQuery = [query, `_rsc=${randomToken()}`].filter(Boolean).join("&");
  const rscRes = await cxxxGet(providerContext, `${base}?${rscQuery}`, {
    referer: `${BASE_URL}/`,
    headers: { RSC: "1", Accept: "*/*" },
    signal,
  });
  if (
    rscRes.status >= 200 &&
    rscRes.status < 400 &&
    !isCloudflareBlock(rscRes.status, rscRes.text) &&
    rscRes.text.includes("userFileId")
  ) {
    return rscRes.text;
  }

  const plainUrl = query ? `${base}?${query}` : base;
  const plainRes = await cxxxGet(providerContext, plainUrl, {
    referer: `${BASE_URL}/`,
    signal,
  });
  if (isCloudflareBlock(plainRes.status, plainRes.text)) {
    throw new Error("Cloudflare verification required for this source.");
  }
  return (plainRes.text || "").replace(/\\"/g, '"');
}

function parseCards(payload: string): Post[] {
  if (!payload) return [];
  const posts: Post[] = [];
  const re = /"thumb"\s*:\s*\{([^{}]*)\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(payload)) !== null) {
    const block = m[1];
    const id = firstMatch(block, /"id"\s*:\s*"([0-9a-f]{24})"/i);
    if (!id) continue;
    const rawTitle = firstMatch(block, /"title"\s*:\s*"((?:[^"\\]|\\.)*)"/);
    const title = cleanText(unescapeStr(rawTitle));
    if (!title) continue;
    const userFileId = firstMatch(block, /"userFileId"\s*:\s*"([^"]+)"/);
    const hru = firstMatch(block, /"hru"\s*:\s*"([^"]+)"/);
    const link = absUrl(hru ? `/video/${hru}` : `/video/${id}`, BASE_URL);
    const image = userFileId
      ? `https://s.xfantazy.com/thumbnail/${userFileId}/w320h180/0`
      : "";
    posts.push({ title, link, image, aspectRatio: 16 / 9 });
  }
  return dedupeCxxxPosts(posts);
}

export const getPosts = async ({
  filter = "top",
  page = 1,
  signal,
  providerContext,
}: {
  filter?: string;
  page?: number;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> => {
  try {
    const [path, sort = ""] = String(filter || "top").split("|");
    const queryParts: string[] = [];
    if (sort) queryParts.push(sort);
    if (page > 1) queryParts.push(`page=${page}`);
    const payload = await fetchPayload(
      providerContext,
      path,
      queryParts.join("&"),
      signal,
    );
    return parseCards(payload);
  } catch (err) {
    throwProviderError("XFantazy", "posts", err);
  }
};

export const getSearchPosts = async ({
  searchQuery,
  page = 1,
  signal,
  providerContext,
}: {
  searchQuery: string;
  page?: number;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> => {
  try {
    const q = encodeURIComponent(String(searchQuery || "").trim());
    if (!q) return [];
    const query = page > 1 ? `page=${page}` : "";
    const payload = await fetchPayload(
      providerContext,
      `search/${q}`,
      query,
      signal,
    );
    return parseCards(payload);
  } catch (err) {
    throwProviderError("XFantazy", "search posts", err);
  }
};
