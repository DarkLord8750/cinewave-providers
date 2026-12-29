import { dedupePosts } from "../html";
import { Post, ProviderContext } from "../types";
import { JIOTV_SEARCH_URL, fetchSonyPageContainers } from "./api";

export function containerToPost(item: any): Post | null {
  if (!item || typeof item !== "object") return null;
  const meta = item.metadata || {};
  const id = String(meta.contentId || item.id || "").trim();
  const title = String(meta.title || item.title || "").trim();
  const emf = meta.emfAttributes || {};
  const image = String(
    emf.portrait_thumb ||
      emf.landscape_thumb ||
      emf.tv_background_image ||
      emf.masthead_background ||
      "",
  ).trim();
  if (!id || !title || !image) return null;

  const subtype = String(meta.objectSubtype || "").toUpperCase();
  const isSeries =
    subtype.includes("SHOW") ||
    subtype.includes("SEASON") ||
    subtype.includes("EPISODE") ||
    subtype.includes("SERIES");
  const isBundle = subtype.includes("BUNDLE");

  return {
    id,
    title,
    link: `slv1|${isBundle ? "bundle" : isSeries ? "show" : "item"}|${id}`,
    image,
    type: isSeries ? "series" : "movie",
    ...(typeof meta.longDescription === "string" && meta.longDescription.trim()
      ? { description: meta.longDescription.trim() }
      : {}),
  };
}

export const getPosts = async function ({
  filter,
  page,
  signal,
  providerContext,
}: {
  filter: string;
  page: number;
  filters?: Record<string, unknown>;
  providerValue?: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  try {
    if ((Number(page) || 1) > 1) return [];
    const clean = String(filter || "page|35223").trim();

    if (clean.startsWith("tray|")) {
      const [, pageId = "35223", trayId = ""] = clean.split("|");
      const containers = await fetchSonyPageContainers(
        providerContext,
        pageId,
        signal,
      );
      const tray = containers.find((c: any) => String(c?.id || "") === trayId);
      const items = Array.isArray(tray?.assets?.containers)
        ? tray.assets.containers
        : [];
      return dedupePosts(
        items
          .map(containerToPost)
          .filter((p: Post | null): p is Post => p !== null),
      );
    }

    const pageId = clean.startsWith("page|") ? clean.slice(5).trim() : clean;
    const containers = await fetchSonyPageContainers(
      providerContext,
      pageId || "35223",
      signal,
    );
    const flat: any[] = [];
    for (const c of containers) {
      if (Array.isArray(c?.assets?.containers)) {
        flat.push(...c.assets.containers);
      }
    }
    return dedupePosts(
      flat
        .map(containerToPost)
        .filter((p: Post | null): p is Post => p !== null),
    );
  } catch (err) {
    console.error("SonyLIV V1 getPosts error:", (err as any)?.message || err);
    return [];
  }
};

export const getSearchPosts = async function ({
  searchQuery,
  page,
  signal,
  providerContext,
}: {
  searchQuery: string;
  page: number;
  providerValue?: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  try {
    if ((Number(page) || 1) > 1) return [];
    const query = String(searchQuery || "").trim();
    if (!query) return [];
    const qLower = query.toLowerCase();

    // Primary: filter live SonyLIV home/TV/movies trays (reliable HTTP 200).
    const pages = ["35223", "7738", "7745"];
    const lists = await Promise.all(
      pages.map((pid) =>
        fetchSonyPageContainers(providerContext, pid, signal).catch(() => []),
      ),
    );
    const matches: Post[] = [];
    for (const containers of lists) {
      for (const tray of containers) {
        const items = Array.isArray(tray?.assets?.containers)
          ? tray.assets.containers
          : [];
        for (const item of items) {
          const post = containerToPost(item);
          if (post && post.title.toLowerCase().includes(qLower)) {
            matches.push(post);
          }
        }
      }
    }
    if (matches.length > 0) return dedupePosts(matches);

    // Secondary: JioTV search API fallback (as used by SonyLIVProvider v2).
    try {
      const res = await providerContext.axios.get(
        `${JIOTV_SEARCH_URL}${encodeURIComponent(query)}`,
        {
          headers: {
            "User-Agent": "Mozilla/5.0",
            Origin: "https://www.jiotv.com",
            Referer: "https://www.jiotv.com/",
          },
          timeout: 6000,
          signal,
          validateStatus: () => true,
        },
      );
      const data = typeof res?.data === "string" ? JSON.parse(res.data) : res?.data;
      const items = Array.isArray(data?.result) ? data.result : [];
      const jioPosts: Post[] = [];
      for (const it of items) {
        const cid = String(it?.id || it?.contentId || "").trim();
        const title = String(it?.name || it?.title || "").trim();
        const rawImg = String(it?.img || it?.poster || "").trim();
        const image = /^https?:\/\//i.test(rawImg)
          ? rawImg
          : rawImg
            ? `https://img.media.jio.com/${rawImg.replace(/^\/+/, "")}`
            : "";
        if (!cid || !title || !image) continue;
        jioPosts.push({
          id: cid,
          title,
          link: `slv1|jio|${cid}`,
          image,
          type: "movie",
        });
      }
      return dedupePosts(jioPosts);
    } catch {
      return [];
    }
  } catch (err) {
    console.error(
      "SonyLIV V1 getSearchPosts error:",
      (err as any)?.message || err,
    );
    return [];
  }
};
