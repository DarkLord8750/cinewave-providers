import type { Catalog } from "../types";

export const catalog: Catalog[] = [
  { title: "Popular", filter: "/anime?order=v-desc" },
  { title: "Recently Updated", filter: "/anime?order=u-desc" },
  { title: "Top Rated", filter: "/anime?order=r-desc" },
  { title: "Newest", filter: "/anime?order=d-desc" },
  { title: "Home", filter: "home" },
];
