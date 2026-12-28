import type { Catalog } from "../types";

export const BASE_URL = "https://desihub.sh";

export const catalog: Catalog[] = [
  { title: "Latest", filter: "" },
  { title: "Explore", filter: "explore" },
  { title: "Feed", filter: "feed" },
];
