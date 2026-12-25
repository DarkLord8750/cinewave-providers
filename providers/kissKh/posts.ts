import { getBaseUrl } from "../getBaseUrl";
import { DEFAULT_REQUEST_TIMEOUT_MS, getApiHeaders } from "../http";
import { Post, ProviderContext } from "../types";

export const getPosts = async function ({
  filter,
  page = 1,
  signal,
  providerContext,
}: {
  filter: string;
  page: number;
  providerValue: string;
  signal: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  const { axios } = providerContext;
  const baseUrl = (await getBaseUrl("kissKh")).replace(/\/+$/, "");
  const cleanFilter = (filter || "/api/DramaList/List?type=0&sub=0&country=0&status=0&order=2").trim();
  const pageParam = /[?&]page=/.test(cleanFilter) ? "" : `${cleanFilter.includes("?") ? "&" : "?"}page=${Math.max(1, Number(page) || 1)}`;
  const typeParam = /[?&]type=/.test(cleanFilter) ? "" : "&type=0";
  const url = `${baseUrl}${cleanFilter}${pageParam}${typeParam}`;
  try {
    const res = await axios.get(url, {
      headers: getApiHeaders(providerContext, { Referer: `${baseUrl}/` }),
      timeout: DEFAULT_REQUEST_TIMEOUT_MS,
      signal,
    });
    const data = res.data?.data;
    const catalog: Post[] = [];
    for (const element of Array.isArray(data) ? data : []) {
      const title = element?.title;
      const link = `${baseUrl}/api/DramaList/Drama/${element?.id}?isq=false`;
      const image = element?.thumbnail;
      const tag =
        element?.label?.trim() ||
        (element?.episodesCount ? `${element.episodesCount} Ep` : undefined);
      if (title && element?.id && image) {
        catalog.push({
          id: String(element.id),
          title,
          link,
          image,
          aspectRatio: 16 / 9,
          ...(tag ? { tag } : {}),
        });
      }
    }
    return catalog;
  } catch (err) {
    console.error("KissKh getPosts error:", (err as any)?.message || err);
    return [];
  }
};

export const getSearchPosts = async function ({
  searchQuery,
  page = 1,
  signal,
  providerContext,
}: {
  searchQuery: string;
  page: number;
  providerValue: string;
  signal: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  if (page > 1) return [];
  const query = String(searchQuery || "").trim();
  if (!query) return [];
  const { axios } = providerContext;
  const baseUrl = (await getBaseUrl("kissKh")).replace(/\/+$/, "");
  const url = `${baseUrl}/api/DramaList/Search?q=${encodeURIComponent(query)}&type=0`;
  try {
    const res = await axios.get(url, {
      headers: getApiHeaders(providerContext, { Referer: `${baseUrl}/` }),
      timeout: DEFAULT_REQUEST_TIMEOUT_MS,
      signal,
    });
    const data = Array.isArray(res.data) ? res.data : [];
    const catalog: Post[] = [];
    for (const element of data) {
      const title = element?.title;
      const link = `${baseUrl}/api/DramaList/Drama/${element?.id}?isq=false`;
      const image = element?.thumbnail;
      const tag =
        element?.label?.trim() ||
        (element?.episodesCount ? `${element.episodesCount} Ep` : undefined);
      if (title && element?.id && image) {
        catalog.push({
          id: String(element.id),
          title,
          link,
          image,
          aspectRatio: 16 / 9,
          ...(tag ? { tag } : {}),
        });
      }
    }
    return catalog;
  } catch (err) {
    console.error("KissKh search error:", (err as any)?.message || err);
    return [];
  }
};
