const urlsEndpoint =
  "https://raw.githubusercontent.com/DarkLord8750/cinewave-providers/refs/heads/main/urls.json";
const urlsFallbackEndpoint =
  "https://cdn.jsdelivr.net/gh/DarkLord8750/cinewave-providers@main/urls.json";
const cacheTtl = 60 * 60 * 1000;
const fetchTimeoutMs = 4500;

type ProviderUrls = Record<string, { url: string }>;

type BaseUrlCache = {
  data?: ProviderUrls;
  expiresAt: number;
  request?: Promise<ProviderUrls>;
};

type ProviderState = {
  __cinewaveProviderBaseUrlCache__?: BaseUrlCache;
};

declare const providerGlobal: ProviderState | undefined;

function getCache(): BaseUrlCache {
  const state =
    typeof providerGlobal !== "undefined" && providerGlobal
      ? providerGlobal
      : (globalThis as typeof globalThis & ProviderState);

  state.__cinewaveProviderBaseUrlCache__ ??= { expiresAt: 0 };
  return state.__cinewaveProviderBaseUrlCache__;
}

async function fetchJsonWithTimeout(url: string): Promise<ProviderUrls> {
  const controller =
    typeof AbortController !== "undefined" ? new AbortController() : undefined;
  const timer = controller
    ? setTimeout(() => controller.abort(), fetchTimeoutMs)
    : undefined;
  try {
    const response = await fetch(url, controller ? { signal: controller.signal } : undefined);
    if (!response.ok) {
      throw new Error(`URL configuration request failed: ${response.status}`);
    }
    return (await response.json()) as ProviderUrls;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function startRefresh(cache: BaseUrlCache): Promise<ProviderUrls> {
  if (cache.request) {
    return cache.request;
  }

  const request = (async () => {
    try {
      return await fetchJsonWithTimeout(urlsEndpoint);
    } catch {
      return await fetchJsonWithTimeout(urlsFallbackEndpoint);
    }
  })()
    .then((data) => {
      cache.data = data;
      cache.expiresAt = Date.now() + cacheTtl;
      return data;
    })
    .catch((error) => {
      if (cache.data) {
        return cache.data;
      }
      throw error;
    })
    .finally(() => {
      cache.request = undefined;
    });

  Object.defineProperty(cache, "request", {
    configurable: true,
    enumerable: false,
    value: request,
    writable: true,
  });
  return request;
}

async function fetchProviderUrls(): Promise<ProviderUrls> {
  const cache = getCache();

  if (cache.data) {
    // Stale-while-revalidate: return cached URLs immediately and refresh in background.
    if (Date.now() >= cache.expiresAt) {
      startRefresh(cache).catch(() => {});
    }
    return cache.data;
  }

  return startRefresh(cache);
}

export const getBaseUrl = async (providerValue: string) => {
  try {
    const providerUrls = await fetchProviderUrls();
    return providerUrls[providerValue]?.url ?? "";
  } catch (error) {
    console.error(`Error fetching baseUrl: ${providerValue}`, error);
    throw error;
  }
};
