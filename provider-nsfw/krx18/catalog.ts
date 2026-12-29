import type { Catalog } from "../../providers/types";

export const catalog: Catalog[] = [
  { title: "Recently added", filter: "movies" },
  { title: "English SUB", filter: "genre/eng-sub" },
  { title: "Korea", filter: "genre/korea" },
  { title: "China", filter: "genre/china" },
  { title: "Japan", filter: "genre/japan" },
  { title: "Thailand", filter: "genre/thailand" },
  { title: "Philippines", filter: "genre/philippines" },
];

export const genres: Catalog[] = [];
