import { DEFAULT_REQUEST_TIMEOUT_MS } from "../http";
import { parseYear } from "../html";
import { Post, ProviderContext } from "../types";
import { imageUrl, pageUrl } from "./page";

const MAIN_URL = "https://www.mxplayer.in";
const API_URL = "https://api.mxplayer.in/v1/web";

const defaultHeaders = {
  Referer: `${MAIN_URL}/`,
  Origin: MAIN_URL,
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
};

async function getUserID(axios: any, signal?: AbortSignal): Promise<string> {
  try {
    const res = await axios.get(MAIN_URL, {
      headers: defaultHeaders,
      timeout: DEFAULT_REQUEST_TIMEOUT_MS,
      signal,
    });
    const cookies = res.headers?.["set-cookie"];
    if (cookies) {
      for (const c of Array.isArray(cookies) ? cookies : [cookies]) {
        if (String(c).includes("UserID=")) {
          const match = String(c).match(/UserID=([^;]+)/);
          return match ? match[1] : "";
        }
      }
    }
    return "";
  } catch {
    return "";
  }
}

const getEndParam = (userId: string) =>
  `&device-density=2&userid=${userId}&platform=com.mxplay.desktop&content-languages=hi,ta,te,ml,en&kids-mode-enabled=false`;

export async function getPosts({
  filter,
  page = 1,
  signal,
  providerContext,
}: {
  filter?: string;
  page?: number;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  const { axios } = providerContext;
  const userId = await getUserID(axios, signal);
  const endParam = getEndParam(userId);
  const queryParams = filter || "browseLangFilterIds=hi&type=1";
  const url = `${API_URL}/detail/browseItem?pageNum=${page}&pageSize=30&isCustomized=true&${queryParams}${endParam}`;

  try {
    const res = await axios.get(url, {
      headers: defaultHeaders,
      timeout: DEFAULT_REQUEST_TIMEOUT_MS,
      signal,
    });
    const items = Array.isArray(res.data?.items) ? res.data.items : [];
    return items.map((item: any) => mapItemToPost(item)).filter((p: Post) => p.title && p.link);
  } catch (err) {
    console.error("MXPlayer getPosts error:", (err as any)?.message || err);
    return [];
  }
}

export async function getSearchPosts({
  searchQuery,
  signal,
  providerContext,
}: {
  searchQuery: string;
  page?: number;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  const { axios } = providerContext;
  const userId = await getUserID(axios, signal);
  const endParam = getEndParam(userId);
  const url = `${API_URL}/search/resultv2?query=${encodeURIComponent(searchQuery)}${endParam}`;

  try {
    const res = await axios.post(url, {}, {
      headers: defaultHeaders,
      timeout: DEFAULT_REQUEST_TIMEOUT_MS,
      signal,
    });
    const sections = Array.isArray(res.data?.sections) ? res.data.sections : [];
    const posts: Post[] = [];
    const seen = new Set<string>();

    for (const section of sections) {
      for (const item of section.items || []) {
        const post = mapItemToPost(item);
        if (!post.title || !post.link || seen.has(post.link)) continue;
        seen.add(post.link);
        posts.push(post);
      }
    }
    return posts;
  } catch (err) {
    console.error("MXPlayer search error:", (err as any)?.message || err);
    return [];
  }
}

function mapItemToPost(item: any): Post {
  let image = "";
  let background = "";
  if (Array.isArray(item.imageInfo)) {
    const portrait = item.imageInfo.find((i: any) => i.type === "portrait_large");
    const landscape = item.imageInfo.find((i: any) => i.type === "landscape_large" || i.type === "bigpic");
    image = portrait?.url
      ? imageUrl(portrait.url)
      : item.imageInfo[0]?.url
        ? imageUrl(item.imageInfo[0].url)
        : "";
    if (landscape?.url) {
      background = imageUrl(landscape.url);
    }
  }

  const type: "movie" | "series" = item.type === "tvshow" ? "series" : "movie";
  const year = parseYear(item.releaseDate || item.year);
  const genres = Array.isArray(item.genres)
    ? item.genres.filter((g: unknown): g is string => typeof g === "string" && g.length > 0)
    : undefined;

  return {
    id: item.id ? String(item.id) : undefined,
    title: item.title || "",
    image,
    link: pageUrl(item.shareUrl || item.webUrl || `/detail/${type}/${item.id}`),
    type,
    ...(year ? { year } : {}),
    ...(background ? { background } : {}),
    ...(typeof item.description === "string" && item.description ? { description: item.description } : {}),
    ...(genres && genres.length > 0 ? { genres } : {}),
  };
}
