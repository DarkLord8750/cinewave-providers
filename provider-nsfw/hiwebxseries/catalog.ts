import type { Catalog } from "../../providers/types";

export const BASE_URL = "https://hiwebxseries.hot";

export const catalog: Catalog[] = [
  { title: "Latest", filter: "" },
  { title: "Short Films", filter: "short-films" },
  { title: "Series", filter: "series" },
  { title: "Categories", filter: "categories" },
];
