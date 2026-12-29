import {
  cleanText,
  cxxxGet,
  isCloudflareBlock,
  makeMovieMeta,
} from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Info, ProviderContext } from "../../providers/types";

const BASE_URL = "https://xfantazy.com";

function randomToken(): string {
  const chars =
    "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let out = "";
  for (let i = 0; i < 16; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function unescapeStr(value: string): string {
  if (!value.includes("\\")) return value;
  return value.replace(
    /\\(?:u([0-9a-fA-F]{4})|([nrt"\\/]))/g,
    (_, hex: string, ch: string) => {
      if (hex) return String.fromCharCode(parseInt(hex, 16));
      if (ch === "n" || ch === "r" || ch === "t") return " ";
      return ch;
    },
  );
}

function firstMatch(text: string, re: RegExp): string {
  const m = re.exec(text);
  return m?.[1] || "";
}

function namesIn(scope: string, field: string): string[] {
  const arrMatch = new RegExp(`"${field}"\\s*:\\s*\\[([\\s\\S]*?)\\]`).exec(scope);
  if (!arrMatch?.[1]) return [];
  const out: string[] = [];
  const re = /"name"\s*:\s*"((?:[^"\\]|\\.)*)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(arrMatch[1])) !== null) {
    const val = cleanText(unescapeStr(m[1]));
    if (val && !out.includes(val)) out.push(val);
  }
  return out;
}

export const getMeta = async ({
  link,
  signal,
  providerContext,
}: {
  link: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Info> => {
  try {
    const path = link
      .replace(BASE_URL, "")
      .replace(/^\/+/, "")
      .split("?")[0];
    let body = "";
    const rscRes = await cxxxGet(
      providerContext,
      `${BASE_URL}/${path}?_rsc=${randomToken()}`,
      { referer: `${BASE_URL}/`, headers: { RSC: "1", Accept: "*/*" }, signal },
    );
    if (
      rscRes.status >= 200 &&
      rscRes.status < 400 &&
      !isCloudflareBlock(rscRes.status, rscRes.text)
    ) {
      body = rscRes.text;
    }
    if (!body.includes('"videoInfo"')) {
      const plainRes = await cxxxGet(providerContext, `${BASE_URL}/${path}`, {
        referer: `${BASE_URL}/`,
        signal,
      });
      if (isCloudflareBlock(plainRes.status, plainRes.text)) {
        throw new Error("Cloudflare verification required for this source.");
      }
      body = (plainRes.text || "").replace(/\\"/g, '"');
    }

    const idx = body.indexOf('"videoInfo"');
    const scope = idx >= 0 ? body.slice(idx) : body;
    const id = firstMatch(scope, /"id"\s*:\s*"([0-9a-f]{24})"/i);
    const rawTitle = firstMatch(scope, /"title"\s*:\s*"((?:[^"\\]|\\.)*)"/);
    const title =
      cleanText(unescapeStr(rawTitle)) ||
      cleanText(path.split("/").pop()?.replace(/-/g, " ")) ||
      "XFantazy Video";
    const description = cleanText(
      unescapeStr(firstMatch(scope, /"description"\s*:\s*"((?:[^"\\]|\\.)*)"/)),
    );
    const userFileId = firstMatch(scope, /"userFileId"\s*:\s*"([^"]+)"/);
    const image = userFileId
      ? `https://s.xfantazy.com/thumbnail/${userFileId}/w320h180/0`
      : "";
    const tags = Array.from(
      new Set([...namesIn(scope, "tags"), ...namesIn(scope, "categories")]),
    );

    return makeMovieMeta({
      title,
      link: id ? `${BASE_URL}/video/${id}` : link,
      image,
      synopsis: description || title,
      tags,
    });
  } catch (err) {
    throwProviderError("XFantazy", "meta", err);
  }
};
