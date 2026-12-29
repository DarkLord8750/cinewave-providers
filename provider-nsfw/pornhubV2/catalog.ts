import { Catalog } from "../../providers/types";

export const catalog: Catalog[] = [
  { title: "Recently Featured", filter: "/video?o=mr&hd=1&page=" },
  { title: "Top Rated", filter: "/video?o=tr&t=w&hd=1&page=" },
  { title: "Most Viewed", filter: "/video?o=mv&t=w&hd=1&page=" },
  { title: "Hottest", filter: "/video?o=ht&t=w&hd=1&page=" },
  { title: "Professional", filter: "/video?p=professional&hd=1&page=" },
  { title: "Longest", filter: "/video?o=lg&hd=1&page=" },
  { title: "Homemade", filter: "/video?p=homemade&hd=1&page=" },
  { title: "Newest", filter: "/video?o=cm&t=w&hd=1&page=" },
];
