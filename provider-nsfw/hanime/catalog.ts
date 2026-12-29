import type { Catalog } from "../../providers/types";

export const catalog: Catalog[] = [
  { title: "Newest", filter: "search:created_at_unix:desc" },
  { title: "Most Viewed", filter: "search:views:desc" },
  { title: "Most Liked", filter: "search:likes:desc" },
  { title: "Recent Releases", filter: "search:released_at_unix:desc" },
  { title: "Home (Landing)", filter: "landing" },
];
