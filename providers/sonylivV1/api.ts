import { DEFAULT_REQUEST_TIMEOUT_MS } from "../http";
import { ProviderContext } from "../types";

export const SONYLIV_API_BASE = "https://apiv2.sonyliv.com/AGL";
export const SONYLIV_PAGE_BASE = `${SONYLIV_API_BASE}/2.6/R/ENG/WEB/IN/MH/PAGE/`;
export const SONYLIV_DETAIL_BASE = `${SONYLIV_API_BASE}/2.6/R/ENG/WEB/IN/MH/DETAIL/`;
export const SONYLIV_BUNDLE_BASE = `${SONYLIV_API_BASE}/1.4/A/ENG/WEB/IN/CONTENT/DETAIL/BUNDLE/`;
export const SONYLIV_TOKEN_URL = `${SONYLIV_API_BASE}/1.4/A/ENG/WEB/ALL/GETTOKEN`;
export const SXCCE_SL_BASE = "https://sxcce.dpdns.org/sl/";
export const JIOTV_SEARCH_URL =
  "https://tv.media.jio.com/apis/v2.3/search/search?query=";

export const SONYLIV_WEB_HEADERS: Record<string, string> = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  Accept: "application/json",
  Origin: "https://www.sonyliv.com",
  Referer: "https://www.sonyliv.com/",
};

const TOKEN_KEY = "sonyliv_v1_token";
const TOKEN_TTL_MS = 60 * 60 * 1000;

let memToken: { value: string; savedAt: number } | null = null;
const pageCache = new Map<string, { containers: any[]; savedAt: number }>();
const PAGE_CACHE_TTL_MS = 5 * 60 * 1000;

function parseJson(raw: any): any | null {
  if (raw && typeof raw === "object") return raw;
  if (typeof raw === "string") {
    const t = raw.trim();
    if (!t || (t[0] !== "{" && t[0] !== "[")) return null;
    try {
      return JSON.parse(t);
    } catch {
      return null;
    }
  }
  return null;
}

export async function getSecurityToken(
  providerContext: ProviderContext,
  signal?: AbortSignal,
  forceRefresh = false,
): Promise<string> {
  const now = Date.now();
  if (!forceRefresh && memToken && now - memToken.savedAt < TOKEN_TTL_MS) {
    return memToken.value;
  }
  if (!forceRefresh && providerContext.kvStore) {
    try {
      const saved = await providerContext.kvStore.get<{
        value: string;
        savedAt: number;
      }>(TOKEN_KEY);
      if (
        saved &&
        typeof saved.value === "string" &&
        saved.value &&
        typeof saved.savedAt === "number" &&
        now - saved.savedAt < TOKEN_TTL_MS
      ) {
        memToken = saved;
        return saved.value;
      }
    } catch {
      // Ignore kvStore read error.
    }
  }

  const res = await providerContext.axios.get(SONYLIV_TOKEN_URL, {
    headers: SONYLIV_WEB_HEADERS,
    timeout: DEFAULT_REQUEST_TIMEOUT_MS,
    signal,
    validateStatus: () => true,
  });
  const body = parseJson(res?.data);
  const value =
    typeof body?.resultObj === "string" ? body.resultObj.trim() : "";
  if (value) {
    const entry = { value, savedAt: Date.now() };
    memToken = entry;
    if (providerContext.kvStore) {
      try {
        await providerContext.kvStore.set(TOKEN_KEY, entry);
      } catch {
        // Ignore kvStore write error.
      }
    }
  }
  return value;
}

export async function sonyApiGet(
  providerContext: ProviderContext,
  url: string,
  signal?: AbortSignal,
): Promise<any | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const token = await getSecurityToken(providerContext, signal, attempt === 1);
    const res = await providerContext.axios.get(url, {
      headers: {
        ...SONYLIV_WEB_HEADERS,
        ...(token ? { security_token: token } : {}),
      },
      timeout: DEFAULT_REQUEST_TIMEOUT_MS,
      signal,
      validateStatus: () => true,
    });
    if ((res?.status === 401 || res?.status === 403) && attempt === 0) {
      continue;
    }
    if (!res || res.status < 200 || res.status >= 300) return null;
    return parseJson(res.data);
  }
  return null;
}

export async function fetchSonyPageContainers(
  providerContext: ProviderContext,
  pageId: string,
  signal?: AbortSignal,
): Promise<any[]> {
  const now = Date.now();
  const cached = pageCache.get(pageId);
  if (cached && now - cached.savedAt < PAGE_CACHE_TTL_MS) {
    return cached.containers;
  }
  const url = `${SONYLIV_PAGE_BASE}${encodeURIComponent(pageId)}?kids_safe=false&from=0&to=25`;
  const data = await sonyApiGet(providerContext, url, signal);
  const containers = Array.isArray(data?.resultObj?.containers)
    ? data.resultObj.containers
    : [];
  if (containers.length > 0) {
    pageCache.set(pageId, { containers, savedAt: now });
  }
  return containers;
}
