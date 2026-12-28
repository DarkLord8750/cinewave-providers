import type { Catalog } from "../types";

export const catalog: Catalog[] = [
  { title: "Latest", filter: "/search?order=recently-uploaded" },
  { title: "Popular", filter: "/search?order=view-count" },
];
