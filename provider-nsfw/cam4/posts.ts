import { cleanText, cxxxGetJson, dedupeCxxxPosts } from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Post, ProviderContext } from "../../providers/types";

const BASE_URL = "https://www.cam4.com";

interface Cam4User {
  username?: string;
  snapshotImageLink?: string;
  userId?: string;
}

interface Cam4Response {
  users?: Cam4User[];
}

export const getPosts = async ({
  filter = "/api/directoryCams?directoryJson=true&online=true&url=true&orderBy=VIDEO_QUALITY&resultsPerPage=60",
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
    const url = `${BASE_URL}${filter}&page=${page}`;
    const data = await cxxxGetJson<Cam4Response>(providerContext, url, {
      referer: `${BASE_URL}/`,
      signal,
    });
    const users = Array.isArray(data?.users) ? data.users : [];
    const posts: Post[] = [];
    for (const u of users) {
      const username = cleanText(u?.username);
      if (!username) continue;
      posts.push({
        title: username,
        link: `${BASE_URL}/${encodeURIComponent(username)}`,
        image: String(u?.snapshotImageLink || "").trim(),
        tag: "LIVE",
        aspectRatio: 16 / 9,
      });
    }
    return dedupeCxxxPosts(posts);
  } catch (err) {
    throwProviderError("Cam4 Live", "posts", err);
  }
};

export const getSearchPosts = async (): Promise<Post[]> => {
  return [];
};
