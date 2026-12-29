import { DEFAULT_REQUEST_TIMEOUT_MS } from "../http";
import { ProviderContext } from "../types";
import {
  generateClientBuild,
  generateDeviceId,
  generateXClientToken,
  generateXTrSignature,
} from "./crypto";

export const MBV2_API_BASE = "https://api3.aoneroom.com";
export const MBV2_TOKEN_URL =
  "https://apig.inmoviebox.com/wefeed-mobile-bff/tab/ranking-list?tabId=0&categoryType=4516404531735022304&page=1&perPage=1";
export const MBV2_H5_API = "https://h5-api.aoneroom.com";
export const MBV2_WEB_FALLBACK_SITES = [
  "https://mzfi.me",
  "https://netnaija.film",
  "https://movieboxhd.net",
  "https://123moviesfree.club",
];

const MBOX_UA =
  "com.community.mbox.in/50020042 (Linux; U; Android 16; en_IN; sdk_gphone64_x86_64; Build/BP22.250325.006; Cronet/133.0.6876.3)";
export const MBV2_PLAY_UA =
  "com.community.oneroom/50020134 (Linux; U; Android 14; en_IN; Pixel 8; Build/UD1A.230803.041; Cronet/145.0.7582.0)";
export const MBV2_WEB_UA =
  "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/154.0.0.0 Mobile Safari/537.36";

const TOKEN_CACHE_KEY = "mbv2_guest_token";
const TOKEN_TTL_MS = 60 * 60 * 1000;

let memoryDeviceId = "";
let memoryToken: { token: string; savedAt: number } | null = null;
let inFlightToken: Promise<string> | null = null;
let memoryWebSite = "";

function getDeviceId(): string {
  if (!memoryDeviceId) memoryDeviceId = generateDeviceId();
  return memoryDeviceId;
}

function parseJsonObject(raw: any): any | null {
  if (raw && typeof raw === "object") return raw;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed || (trimmed[0] !== "{" && trimmed[0] !== "[")) return null;
    try {
      return JSON.parse(trimmed);
    } catch {
      return null;
    }
  }
  return null;
}

function readHeaderCaseInsensitive(headers: any, name: string): string {
  if (!headers || typeof headers !== "object") return "";
  const target = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === target && v !== undefined && v !== null) {
      return Array.isArray(v) ? String(v[0] || "") : String(v);
    }
  }
  return "";
}

export function buildSignedHeaders(params: {
  method: "GET" | "POST";
  url: string;
  body?: string | null;
  token?: string;
  playMode?: boolean;
}): Record<string, string> {
  const now = Date.now();
  const contentType =
    params.method === "POST"
      ? "application/json; charset=utf-8"
      : "application/json";
  const clientInfo = params.playMode
    ? {
        package_name: "com.community.oneroom",
        version_name: "4.0.04.1112.03",
        version_code: 50020134,
        os: "android",
        os_version: "14",
        device_id: getDeviceId(),
        install_store: "official",
        gaid: "1b2212c1-dadf-43c3-a0c8-bd6ce48ae22d",
        brand: "Google",
        model: "Pixel 8",
        system_language: "en",
        net: "NETWORK_WIFI",
        region: "IN",
        timezone: "Asia/Calcutta",
        sp_code: "21403",
      }
    : {
        package_name: "com.community.mbox.in",
        version_name: "3.0.03.0529.03",
        version_code: 50020042,
        os: "android",
        os_version: "16",
        device_id: getDeviceId(),
        install_store: "ps",
        gaid: "d7578036d13336cc",
        brand: "google",
        model: "SM-S918B",
        system_language: "en",
        net: "NETWORK_WIFI",
        region: "IN",
        timezone: "Asia/Calcutta",
        sp_code: "",
      };

  const headers: Record<string, string> = {
    "user-agent": params.playMode ? MBV2_PLAY_UA : MBOX_UA,
    accept: "application/json",
    "content-type": contentType,
    "x-client-token": generateXClientToken(now),
    "x-tr-signature": generateXTrSignature({
      method: params.method,
      accept: "application/json",
      contentType,
      url: params.url,
      body: params.body ?? null,
      timestamp: now,
    }),
    "x-client-info": JSON.stringify(clientInfo),
    "x-client-status": "0",
  };
  if (params.playMode) {
    headers["x-play-mode"] = "2";
    headers["x-client-build"] = generateClientBuild(now);
  }
  if (params.token) {
    headers["Authorization"] = `Bearer ${params.token}`;
  }
  return headers;
}

export async function getGuestToken(
  providerContext: ProviderContext,
  signal?: AbortSignal,
  forceRefresh = false,
): Promise<string> {
  const now = Date.now();
  if (!forceRefresh && memoryToken && now - memoryToken.savedAt < TOKEN_TTL_MS) {
    return memoryToken.token;
  }

  if (!forceRefresh && providerContext.kvStore) {
    try {
      const stored = await providerContext.kvStore.get<{
        token: string;
        savedAt: number;
      }>(TOKEN_CACHE_KEY);
      if (
        stored &&
        typeof stored.token === "string" &&
        stored.token &&
        typeof stored.savedAt === "number" &&
        now - stored.savedAt < TOKEN_TTL_MS
      ) {
        memoryToken = stored;
        return stored.token;
      }
    } catch {
      // Ignore kvStore read failures.
    }
  }

  if (!forceRefresh && inFlightToken) return inFlightToken;

  const task = (async () => {
    try {
      const headers = buildSignedHeaders({
        method: "GET",
        url: MBV2_TOKEN_URL,
      });
      const res = await providerContext.axios.get(MBV2_TOKEN_URL, {
        headers,
        timeout: DEFAULT_REQUEST_TIMEOUT_MS,
        signal,
        validateStatus: () => true,
      });
      const xUser = readHeaderCaseInsensitive(res?.headers, "x-user");
      const parsed = parseJsonObject(xUser);
      const token =
        parsed && typeof parsed.token === "string" ? parsed.token.trim() : "";
      if (token) {
        const entry = { token, savedAt: Date.now() };
        memoryToken = entry;
        if (providerContext.kvStore) {
          try {
            await providerContext.kvStore.set(TOKEN_CACHE_KEY, entry);
          } catch {
            // Ignore kvStore write failures.
          }
        }
      }
      return token;
    } catch {
      return "";
    } finally {
      inFlightToken = null;
    }
  })();

  if (!forceRefresh) inFlightToken = task;
  return task;
}

export async function mbv2Get(
  providerContext: ProviderContext,
  url: string,
  opts?: { signal?: AbortSignal; playMode?: boolean },
): Promise<any | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const token = await getGuestToken(providerContext, opts?.signal, attempt === 1);
    const headers = buildSignedHeaders({
      method: "GET",
      url,
      token: token || undefined,
      playMode: opts?.playMode,
    });
    const res = await providerContext.axios.get(url, {
      headers,
      timeout: DEFAULT_REQUEST_TIMEOUT_MS,
      signal: opts?.signal,
      validateStatus: () => true,
    });
    if ((res?.status === 401 || res?.status === 403) && attempt === 0) {
      continue;
    }
    if (!res || res.status < 200 || res.status >= 300) return null;
    const body = parseJsonObject(res.data);
    return body?.data ?? body ?? null;
  }
  return null;
}

export async function mbv2Post(
  providerContext: ProviderContext,
  url: string,
  payload: Record<string, any>,
  signal?: AbortSignal,
): Promise<any | null> {
  const bodyStr = JSON.stringify(payload);
  for (let attempt = 0; attempt < 2; attempt++) {
    const token = await getGuestToken(providerContext, signal, attempt === 1);
    const headers = buildSignedHeaders({
      method: "POST",
      url,
      body: bodyStr,
      token: token || undefined,
    });
    const res = await providerContext.axios.post(url, bodyStr, {
      headers,
      timeout: DEFAULT_REQUEST_TIMEOUT_MS,
      signal,
      validateStatus: () => true,
    });
    if ((res?.status === 401 || res?.status === 403) && attempt === 0) {
      continue;
    }
    if (!res || res.status < 200 || res.status >= 300) return null;
    const body = parseJsonObject(res.data);
    return body?.data ?? body ?? null;
  }
  return null;
}

export async function getWebPlayerSites(
  providerContext: ProviderContext,
  signal?: AbortSignal,
): Promise<string[]> {
  if (!memoryWebSite) {
    try {
      const res = await providerContext.axios.get(
        `${MBV2_H5_API}/wefeed-h5-bff/web/media-player/get-domain?host=moviebox.ph`,
        {
          headers: {
            "User-Agent": MBV2_WEB_UA,
            Accept: "application/json",
            Referer: `${MBV2_H5_API}/`,
          },
          timeout: 6000,
          signal,
          validateStatus: () => true,
        },
      );
      const body = parseJsonObject(res?.data);
      const raw = typeof body?.data === "string" ? body.data.trim().replace(/\/+$/, "") : "";
      if (/^https:\/\//i.test(raw)) memoryWebSite = raw;
    } catch {
      // Fall back to static mirror list.
    }
  }
  return Array.from(
    new Set([memoryWebSite, ...MBV2_WEB_FALLBACK_SITES].filter(Boolean)),
  );
}
