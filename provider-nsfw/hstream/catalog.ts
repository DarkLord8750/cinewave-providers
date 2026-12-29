import type { Catalog } from "../../providers/types";

export const catalog: Catalog[] = [
  { title: "Latest", filter: "/search?order=recently-uploaded" },
  { title: "Popular", filter: "/search?order=view-count" },
];
