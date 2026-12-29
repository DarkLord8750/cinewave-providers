import type { Catalog } from "../../providers/types";

export const BASE_URL = "https://ixiporn.live";

export const catalog: Catalog[] = [
  { title: "Latest Release", filter: "filter=latest" },
  { title: "Most Viewed", filter: "filter=most" },
  { title: "Top Rated", filter: "filter=popular" },
  { title: "Longest", filter: "filter=longest" },
  { title: "Ullu Web Series", filter: "s=ullu" },
  { title: "Hunter Web Series", filter: "s=hunters" },
  { title: "Prime Play", filter: "s=primeplay" },
  { title: "Besharams Web Series", filter: "s=besharams" },
  { title: "Neonx", filter: "s=neonx" },
  { title: "Voovi Web Series", filter: "s=voovi" },
];
