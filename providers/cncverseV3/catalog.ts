import { Catalog } from "../types";

export const catalog: Catalog[] = [
  { title: "Netflix • All Home Trays", filter: "nf|all" },
  { title: "Netflix • Movies", filter: "nf|movies" },
  { title: "Netflix • Series", filter: "nf|series" },
  { title: "Prime Video • All Home Trays", filter: "pv|all" },
  { title: "Prime Video • Movies", filter: "pv|movies" },
  { title: "Prime Video • Series", filter: "pv|series" },
  { title: "Disney+ Hotstar • All Home Trays", filter: "hs|all" },
  { title: "Disney+ Hotstar • Movies", filter: "hs|movies" },
  { title: "Disney+ Hotstar • Series", filter: "hs|series" },
];

export const genres: Catalog[] = [
  { title: "Action (Netflix)", filter: "nf|Action" },
  { title: "Comedy (Netflix)", filter: "nf|Comedy" },
  { title: "Drama (Netflix)", filter: "nf|Drama" },
  { title: "Thriller (Netflix)", filter: "nf|Thriller" },
  { title: "Action (Prime)", filter: "pv|Action" },
  { title: "Drama (Prime)", filter: "pv|Drama" },
  { title: "Action (Hotstar)", filter: "hs|Action" },
  { title: "Drama (Hotstar)", filter: "hs|Drama" },
];
