import type { Catalog } from "../../providers/types";

export const catalog: Catalog[] = [
  { title: "Trending", filter: "trending" },
  { title: "Uncensored", filter: "uncensored" },
  { title: "Being Watched", filter: "videos?sort=being_watched" },
  { title: "Most Viewed", filter: "videos?sort=most_viewed" },
  { title: "Top Favorites", filter: "videos?sort=top_favorites" },
];
