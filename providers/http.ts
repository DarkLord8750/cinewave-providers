import { ProviderContext } from "./types";

export const DEFAULT_REQUEST_TIMEOUT_MS = 12000;

/** Headers suited for JSON/API requests without navigation-only Sec-Fetch-* flags. */
export function getApiHeaders(
  providerContext: ProviderContext,
  extra?: Record<string, string>,
): Record<string, string> {
  return {
    "User-Agent":
      providerContext.commonHeaders?.["User-Agent"] ||
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    Accept: "application/json, text/plain, */*",
    "Accept-Language":
      providerContext.commonHeaders?.["Accept-Language"] || "en-US,en;q=0.9",
    ...(extra || {}),
  };
}

/** Strips a leading UTF-8 BOM if present. */
export function stripBom(value: string): string {
  return value.replace(/^\uFEFF/, "");
}

/** Safely parses JSON objects or BOM-prefixed JSON strings, returning null for HTML/invalid data. */
export function safeJsonParse<T = any>(data: unknown): T | null {
  if (data && typeof data === "object") return data as T;
  if (typeof data !== "string") return null;
  const cleaned = stripBom(data).trim();
  if (!cleaned || cleaned.startsWith("<")) return null;
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    return null;
  }
}

/** Detects standard Cloudflare challenge responses without attempting to bypass them. */
export function isCloudflareChallenge(response: any): boolean {
  if (!response) return false;
  const headers = response.headers;
  const getHeader = (name: string): string => {
    if (!headers || typeof headers !== "object") return "";
    if (typeof headers.get === "function") return String(headers.get(name) || "");
    const lower = name.toLowerCase();
    for (const [k, v] of Object.entries(headers)) {
      if (k.toLowerCase() === lower && v !== undefined && v !== null) {
        return Array.isArray(v) ? v.join(", ") : String(v);
      }
    }
    return "";
  };
  if (getHeader("cf-mitigated").toLowerCase() === "challenge") return true;
  const body = typeof response.data === "string" ? response.data : "";
  if (
    /<title>\s*(?:Just a moment|Attention Required)[^<]*<\/title>|<form[^>]+id=["']challenge-form["']|id=["']cf-challenge-running["']|challenges\.cloudflare\.com\/turnstile|\/cdn-cgi\/challenge-platform/i.test(
      body,
    )
  ) {
    return true;
  }
  return (
    response.status === 403 &&
    getHeader("server").toLowerCase().includes("cloudflare")
  );
}

/** Redacts query strings and embedded credentials from URLs before logging or throwing errors. */
export function redactUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    parsed.username = "";
    parsed.password = "";
    if (parsed.search) parsed.search = "?[redacted]";
    return parsed.href;
  } catch {
    return String(rawUrl || "").replace(/\?.*$/, "?[redacted]");
  }
}

/** Executes an async mapper with bounded concurrency to stay within sandbox limits. */
export async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  mapper: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const safeLimit = Math.max(1, Math.min(limit || 1, items.length || 1));
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  async function worker() {
    while (nextIndex < items.length) {
      const idx = nextIndex++;
      results[idx] = await mapper(items[idx], idx);
    }
  }

  await Promise.all(Array.from({ length: safeLimit }, () => worker()));
  return results;
}
