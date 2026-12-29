import type { Catalog } from "../../providers/types";

export const BASE_URL = "https://mmsvibex.fit";

export const catalog: Catalog[] = [
  { title: "Latest Videos", filter: "" },
  { title: "Indian", filter: "category/indian/" },
  { title: "Desi", filter: "category/desi/" },
  { title: "Others", filter: "category/others/" },
  { title: "Photos", filter: "photos/" },
];
