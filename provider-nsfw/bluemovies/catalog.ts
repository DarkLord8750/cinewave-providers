import { Catalog } from "../../providers/types";

export const catalog: Catalog[] = [
  { title: "New Movies", filter: "/page/%d/" },
  { title: "Popular Movies", filter: "/page/%d/?filter=most-viewed" },
  { title: "Our Choice", filter: "/release-year/2026/page/%d/" },
];

export const genres: Catalog[] = [];
