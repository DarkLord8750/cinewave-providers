import type { Catalog } from "../../providers/types";

export const catalog: Catalog[] = [
  { title: "New", filter: "top" },
  { title: "Trending", filter: "trending" },
  { title: "Most Viewed", filter: "top|sort=mostViewed" },
];
