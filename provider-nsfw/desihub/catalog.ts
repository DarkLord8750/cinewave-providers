import type { Catalog } from "../../providers/types";

export const BASE_URL = "https://desihub.sh";

export const catalog: Catalog[] = [
  { title: "Latest", filter: "" },
  { title: "Explore", filter: "explore" },
  { title: "Feed", filter: "feed" },
];
