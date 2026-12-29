import {
  cleanText,
  cxxxGetJson,
  cxxxPost,
  dedupeCxxxPosts,
  parseJsonSafe,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Post, ProviderContext } from "../../providers/types";

const BASE_URL = "https://server.cinewebby.com";
const API_URL = `${BASE_URL}/api/user`;

interface Cine18Card {
  uid: string;
  title?: string;
  portrait_img?: string;
  banner_img?: string;
  image_type?: string;
}

interface Cine18Section {
  name?: string;
  mappings?: { video_card?: Cine18Card }[];
}

function cardToPost(card: Cine18Card | undefined, landscape?: boolean): Post | null {
  if (!card?.uid || !card?.title) return null;
  const preferLandscape =
    landscape !== undefined ? landscape : card.image_type === "landscape";
  const image = preferLandscape
    ? card.banner_img || card.portrait_img || ""
    : card.portrait_img || card.banner_img || "";
  return {
    title: cleanText(card.title),
    link: `${API_URL}/video-card/${encodeURIComponent(card.uid)}`,
    image: String(image || "").trim(),
    ...(preferLandscape ? { aspectRatio: 16 / 9 } : {}),
  };
}

export const getPosts = async ({
  filter = "home",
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
    if (filter === "home" && page === 1) {
      const sections = await cxxxGetJson<Cine18Section[]>(
        providerContext,
        `${API_URL}/section`,
        { referer: `${BASE_URL}/`, signal },
      );
      if (Array.isArray(sections)) {
        const posts: Post[] = [];
        for (const section of sections.slice(0, 15)) {
          const mappings = Array.isArray(section?.mappings) ? section.mappings : [];
          for (const m of mappings) {
            const p = cardToPost(m?.video_card);
            if (p) posts.push(p);
          }
        }
        const deduped = dedupeCxxxPosts(posts);
        if (deduped.length > 0) return deduped;
      }
    }

    const res = await cxxxPost(
      providerContext,
      `${API_URL}/filter-videos`,
      `page=${encodeURIComponent(String(page))}`,
      {
        referer: `${BASE_URL}/`,
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        signal,
      },
    );
    const cards = parseJsonSafe<Cine18Card[]>(res.data ?? res.text) || [];
    const posts = Array.isArray(cards)
      ? cards.map((c) => cardToPost(c, true)).filter(Boolean) as Post[]
      : [];
    return dedupeCxxxPosts(posts);
  } catch (err) {
    throwProviderError("Cine18", "posts", err);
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
    if (page > 1) return [];
    const query = String(searchQuery || "").trim();
    if (!query) return [];
    const attempts = [query];
    if (query.includes(" ")) {
      attempts.push(
        ...query
          .split(/\s+/)
          .filter(Boolean)
          .sort((a, b) => b.length - a.length),
      );
    }
    for (const term of attempts) {
      const cards = await cxxxGetJson<Cine18Card[]>(
        providerContext,
        `${API_URL}/search-videos?search=${encodeURIComponent(term)}`,
        { referer: `${BASE_URL}/`, signal },
      );
      if (Array.isArray(cards) && cards.length > 0) {
        return dedupeCxxxPosts(
          cards.map((c) => cardToPost(c, false)).filter(Boolean) as Post[],
        );
      }
    }
    return [];
  } catch (err) {
    throwProviderError("Cine18", "search posts", err);
  }
};
