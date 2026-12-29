import { dedupePosts } from "../html";
import {
  NetMirrorOtt,
  netMirrorGetPosts,
  netMirrorSearch,
  setNetMirrorWebViewEnabled,
} from "../netMirrorCommon";
import { Post, ProviderContext } from "../types";

setNetMirrorWebViewEnabled(false);

export function encodeMobileLink(prefix: NetMirrorOtt, rawLink: string): string {
  const ott = prefix || "nf";
  return `cncv3|${ott}|${rawLink}`;
}

export function decodeMobileLink(raw: string): {
  prefix: NetMirrorOtt;
  link: string;
} {
  const s = String(raw || "");
  if (s.startsWith("cncv3|")) {
    const first = s.indexOf("|");
    const second = s.indexOf("|", first + 1);
    if (second > first) {
      const ott = s.slice(first + 1, second);
      const link = s.slice(second + 1);
      const prefix: NetMirrorOtt = ott === "pv" || ott === "hs" ? ott : "";
      return { prefix, link };
    }
  }
  return { prefix: "", link: s };
}

function parseOttFilter(filter: string): {
  prefix: NetMirrorOtt;
  subFilter: string;
} {
  const s = String(filter || "nf|all").trim();
  const sep = s.indexOf("|");
  if (sep < 0) return { prefix: "", subFilter: s || "all" };
  const ott = s.slice(0, sep).trim().toLowerCase();
  const subFilter = s.slice(sep + 1).trim() || "all";
  const prefix: NetMirrorOtt = ott === "pv" || ott === "hs" ? ott : "";
  return { prefix, subFilter };
}

export const getPosts = async function ({
  filter,
  page,
  providerValue,
  signal,
  providerContext,
}: {
  filter: string;
  page: number;
  providerValue: string;
  signal: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  const { prefix, subFilter } = parseOttFilter(filter);
  const posts = await netMirrorGetPosts({
    filter: subFilter,
    page,
    prefix,
    providerValue,
    signal,
    providerContext,
  });
  return posts.map((p) => ({
    ...p,
    link: encodeMobileLink(prefix, p.link),
  }));
};

export const getSearchPosts = async function ({
  searchQuery,
  page,
  providerValue,
  signal,
  providerContext,
}: {
  searchQuery: string;
  page: number;
  providerValue: string;
  signal: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  const otts: NetMirrorOtt[] = ["", "pv", "hs"];
  const results = await Promise.all(
    otts.map(async (prefix) => {
      try {
        const items = await netMirrorSearch({
          searchQuery,
          page,
          prefix,
          providerValue,
          signal,
          providerContext,
        });
        return items.map((p) => ({
          ...p,
          link: encodeMobileLink(prefix, p.link),
        }));
      } catch {
        return [];
      }
    }),
  );
  return dedupePosts(results.flat());
};
