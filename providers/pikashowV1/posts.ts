import { dedupePosts } from "../html";
import { DEFAULT_REQUEST_TIMEOUT_MS } from "../http";
import { Post, ProviderContext } from "../types";

export const PIKASHOW_BASES = [
  "https://manoda.co",
  "https://samui390dod.com",
];

function extractList(data: any): any[] {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.videos)) return data.videos;
  if (Array.isArray(data?.results)) return data.results;
  return [];
}

function mapItemToPost(item: any): Post | null {
  if (!item || typeof item !== "object") return null;
  const id = String(item.id || item._id || "").trim();
  const title = String(item.title || item.name || "").trim();
  const image = String(
    item.poster || item.image || item.thumbnail || item.cover || "",
  ).trim();
  if (!id || !title || !image) return null;
  const isSeries =
    String(item.type || "").toLowerCase().includes("series") ||
    Array.isArray(item.seasons);
  return {
    id,
    title,
    link: `pika|${isSeries ? "series" : "movie"}|${id}`,
    image,
    type: isSeries ? "series" : "movie",
  };
}

async function fetchPikaVideos(
  providerContext: ProviderContext,
  path: string,
  signal?: AbortSignal,
): Promise<any[]> {
  for (const base of PIKASHOW_BASES) {
    try {
      const res = await providerContext.axios.get(`${base}${path}`, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36",
          Accept: "application/json",
        },
        timeout: DEFAULT_REQUEST_TIMEOUT_MS,
        signal,
        validateStatus: () => true,
      });
      if (!res || res.status < 200 || res.status >= 300) continue;
      const body =
        typeof res.data === "string"
          ? (() => {
              try {
                return JSON.parse(res.data);
              } catch {
                return null;
              }
            })()
          : res.data;
      const list = extractList(body);
      if (list.length > 0) return list;
    } catch {
      // Try next mirror.
    }
  }
  return [];
}

export const getPosts = async function ({
  filter,
  page,
  signal,
  providerContext,
}: {
  filter: string;
  page: number;
  providerValue?: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  try {
    const safePage = Math.max(1, Number(page) || 1);
    const cat = encodeURIComponent(String(filter || "latest"));
    const items = await fetchPikaVideos(
      providerContext,
      `/v1/api/videos?category=${cat}&page=${safePage}`,
      signal,
    );
    return dedupePosts(
      items
        .map(mapItemToPost)
        .filter((p: Post | null): p is Post => p !== null),
    );
  } catch (err) {
    console.error("Pikashow V1 getPosts error:", (err as any)?.message || err);
    return [];
  }
};

export const getSearchPosts = async function ({
  searchQuery,
  page,
  signal,
  providerContext,
}: {
  searchQuery: string;
  page: number;
  providerValue?: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  try {
    const q = String(searchQuery || "").trim();
    if (!q) return [];
    const safePage = Math.max(1, Number(page) || 1);
    const items = await fetchPikaVideos(
      providerContext,
      `/v1/api/videos?search=${encodeURIComponent(q)}&page=${safePage}`,
      signal,
    );
    return dedupePosts(
      items
        .map(mapItemToPost)
        .filter((p: Post | null): p is Post => p !== null),
    );
  } catch (err) {
    console.error(
      "Pikashow V1 getSearchPosts error:",
      (err as any)?.message || err,
    );
    return [];
  }
};
