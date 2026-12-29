import type { Catalog } from "../../providers/types";

export const catalog: Catalog[] = [
  { title: "Trending", filter: "/video?o=tr" },
  { title: "Hot", filter: "/video?o=ht" },
  { title: "Most Viewed", filter: "/video?o=mv" },
  { title: "Most Viewed Weekly", filter: "/video?o=mv&t=w" },
  { title: "Most Viewed Monthly", filter: "/video?o=mv&t=m" },
  { title: "Top Rated Weekly", filter: "/video?o=tr&t=w" },
  { title: "Top Rated Monthly", filter: "/video?o=tr&t=m" },
  { title: "Newest", filter: "/video?o=cm" },
  { title: "Longest", filter: "/video?o=lg" },
  { title: "HD", filter: "/video?hd=1" },
  { title: "Recommended", filter: "/" },
];

export const genres: Catalog[] = [
  { title: "Indian", filter: "/video?c=101" },
  { title: "Amateur", filter: "/video?c=3" },
  { title: "MILF", filter: "/video?c=29" },
  { title: "Asian", filter: "/video?c=1" },
  { title: "Homemade", filter: "/video?c=501" },
  { title: "Lesbian", filter: "/video?c=27" },
  { title: "Anal", filter: "/video?c=35" },
  { title: "Hardcore", filter: "/video?c=21" },
  { title: "Japanese", filter: "/video?c=111" },
];
