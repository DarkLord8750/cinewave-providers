import { cleanText, cxxxGetJson, dedupeCxxxPosts } from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Post, ProviderContext } from "../../providers/types";

const BASE_URL = "https://chaturbate.com";

interface ChaturbateRoom {
  img?: string;
  username?: string;
  subject?: string;
}

interface ChaturbateResponse {
  rooms?: ChaturbateRoom[];
}

function mapRooms(data: ChaturbateResponse | null): Post[] {
  const rooms = Array.isArray(data?.rooms) ? data.rooms : [];
  const posts: Post[] = [];
  for (const room of rooms) {
    const username = cleanText(room?.username);
    if (!username) continue;
    posts.push({
      title: username,
      link: `${BASE_URL}/${encodeURIComponent(username)}/`,
      image: String(room?.img || "").trim(),
      tag: "LIVE",
      aspectRatio: 16 / 9,
    });
  }
  return dedupeCxxxPosts(posts);
}

export const getPosts = async ({
  filter = "/api/ts/roomlist/room-list/?limit=90",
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
    const offset = page <= 1 ? 0 : 90 * (page - 1);
    const url = `${BASE_URL}${filter}&offset=${offset}`;
    const data = await cxxxGetJson<ChaturbateResponse>(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    return mapRooms(data);
  } catch (err) {
    throwProviderError("Chaturbate Live", "posts", err);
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
    const offset = page <= 1 ? 0 : 90 * (page - 1);
    const url = `${BASE_URL}/api/ts/roomlist/room-list/?hashtags=${q}&limit=90&offset=${offset}`;
    const data = await cxxxGetJson<ChaturbateResponse>(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    return mapRooms(data);
  } catch (err) {
    throwProviderError("Chaturbate Live", "search posts", err);
  }
};
