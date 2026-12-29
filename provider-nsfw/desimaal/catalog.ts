import type { Catalog } from "../../providers/types";

export const BASE_URL = "https://desimaal.live";
export const API_URL = "https://api.desimaal.live/api";
export const API_KEY =
  "c4b5a69d8e7f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b";

export const catalog: Catalog[] = [
  { title: "Latest", filter: "" },
  { title: "Trending", filter: "trending" },
];
