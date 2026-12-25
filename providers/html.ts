import { Post } from "./types";

/** Resolves a relative URL against a base origin and rejects non-HTTP(S) protocols. */
export function toAbsoluteUrl(value: string, baseUrl: string): string {
  const trimmed = String(value || "").trim();
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed, baseUrl);
    return /^https?:$/.test(parsed.protocol) ? parsed.href : "";
  } catch {
    return "";
  }
}

/** Extracts a plausible 4-digit release year (1900-2099) from text. */
export function parseYear(raw: unknown): number | undefined {
  const match = String(raw || "").match(/\b(19\d{2}|20\d{2})\b/);
  return match ? Number(match[1]) : undefined;
}

/** Extracts the first IMDb title ID (tt...) from a URL or text string. */
export function extractImdbId(value: string): string | undefined {
  return String(value || "").match(/tt\d+/)?.[0];
}

/** Deduplicates posts by stable id (when present) or link while preserving order. */
export function dedupePosts(posts: Post[]): Post[] {
  const seen = new Set<string>();
  const out: Post[] = [];
  for (const post of posts) {
    const key = post.id ? `id:${post.id}` : `link:${post.link}`;
    if (!post.title || !post.link || seen.has(key)) continue;
    seen.add(key);
    out.push(post);
  }
  return out;
}
