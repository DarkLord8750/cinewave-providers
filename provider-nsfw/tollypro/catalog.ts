import { cxxxGetJson } from "../cxxxCommon";
import type { Catalog, ProviderContext } from "../../providers/types";

export const DEFAULT_BASE_URL = "https://tellyhd.media";
const DOMAINS_URL =
  "https://raw.githubusercontent.com/phisher98/Utils/refs/heads/main/domains.json";

let cachedBaseUrl = "";

export async function getTellyBaseUrl(
  providerContext: ProviderContext,
  signal?: AbortSignal,
): Promise<string> {
  if (cachedBaseUrl) return cachedBaseUrl;
  try {
    const data = await cxxxGetJson<{ tellyhd?: string }>(providerContext, DOMAINS_URL, {
      signal,
      timeout: 6000,
    });
    const url = String(data?.tellyhd || "").trim().replace(/\/+$/, "");
    if (/^https?:\/\//i.test(url)) {
      cachedBaseUrl = url;
      return cachedBaseUrl;
    }
  } catch {
    // Fall back to default domain.
  }
  return DEFAULT_BASE_URL;
}

const currentYear = new Date().getFullYear();

export const catalog: Catalog[] = [
  { title: "Latest", filter: `release/${currentYear}` },
  { title: "USA", filter: "genre/usa" },
  { title: "JAV", filter: "genre/jav" },
  { title: "Bindastimes", filter: "genre/bindastimes" },
  { title: "Hunters", filter: "genre/hunters" },
  { title: "Neonx", filter: "genre/neonx" },
  { title: "Philippine", filter: "genre/philippine" },
  { title: "Primeplay", filter: "genre/primeplay" },
  { title: "Primeshots", filter: "genre/primeshots" },
  { title: "Rabbit", filter: "genre/rabbit" },
  { title: "Vivamax", filter: "genre/vivamax" },
];
