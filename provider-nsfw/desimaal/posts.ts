import {
  CXXX_UA,
  cleanText,
  cxxxGet,
  dedupeCxxxPosts,
  isCloudflareBlock,
  parseJsonSafe,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Post, ProviderContext } from "../../providers/types";
import { API_KEY, API_URL, BASE_URL } from "./catalog";
import { cryptoJsDecrypt, cryptoJsEncrypt } from "./crypto";

export async function desimaalApiGet(
  providerContext: ProviderContext,
  path: string,
  signal?: AbortSignal,
): Promise<any | null> {
  const token = cryptoJsEncrypt(String(Date.now()), API_KEY);
  const res = await cxxxGet(providerContext, `${API_URL}${path}`, {
    referer: `${BASE_URL}/`,
    headers: {
      "x-api-token": token,
      "Content-Type": "application/json",
      Accept: "*/*",
      Origin: BASE_URL,
      "User-Agent": CXXX_UA,
    },
    timeout: 20000,
    signal,
  });
  if (isCloudflareBlock(res.status, res.text)) {
    throw new Error("Cloudflare verification required for this source.");
  }
  const root = parseJsonSafe<any>(res.data ?? res.text);
  if (!root) return null;
  const payload = typeof root.payload === "string" ? root.payload : "";
  if (!payload) return root;
  const plain = cryptoJsDecrypt(payload, API_KEY);
  if (!plain) return null;
  return parseJsonSafe<any>(plain);
}

function mapItems(rawList: any): Post[] {
  if (!Array.isArray(rawList)) return [];
  const posts: Post[] = [];
  for (const item of rawList) {
    const id = cleanText(item?._id);
    const title = cleanText(item?.title);
    if (!id || !title) continue;
    posts.push({
      title,
      link: `${BASE_URL}/video/${id}`,
      image: cleanText(item?.thumbnail),
    });
  }
  return dedupeCxxxPosts(posts);
}

export const getPosts = async function ({
  filter,
  page = 1,
  signal,
  providerContext,
}: {
  filter: string;
  page?: number;
  filters?: Record<string, unknown>;
  providerValue?: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  try {
    const p = Math.max(1, page || 1);
    if (filter === "trending" && p > 1) return [];
    const path =
      filter === "trending"
        ? "/videos?random=true&limit=30"
        : `/videos?page=${p}&limit=30`;
    const json = await desimaalApiGet(providerContext, path, signal);
    return mapItems(json?.data);
  } catch (err) {
    throwProviderError("Desimaal", "getPosts", err);
  }
};

export const getSearchPosts = async function ({
  searchQuery,
  page = 1,
  signal,
  providerContext,
}: {
  searchQuery: string;
  page?: number;
  providerValue?: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  try {
    const q = String(searchQuery || "").trim();
    if (!q) return [];
    const p = Math.max(1, page || 1);
    const json = await desimaalApiGet(
      providerContext,
      `/videos/search?q=${encodeURIComponent(q)}&page=${p}&limit=30`,
      signal,
    );
    return mapItems(json?.data);
  } catch (err) {
    throwProviderError("Desimaal", "getSearchPosts", err);
  }
};
