import type { Catalog } from "../../providers/types";

export const BASE_URL = "https://ymaal.co";

export const catalog: Catalog[] = [
  { title: "Latest", filter: "" },
  { title: "Ullu", filter: "channel/ullu" },
  { title: "Altt", filter: "channel/altt" },
  { title: "Feel", filter: "channel/feel" },
  { title: "Kooku", filter: "channel/kooku" },
  { title: "PrimePlay", filter: "channel/primeplay" },
  { title: "HitPrime", filter: "channel/hitprime" },
];
