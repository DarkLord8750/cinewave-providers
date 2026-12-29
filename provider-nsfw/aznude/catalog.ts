import type { Catalog } from "../../providers/types";

export const catalog: Catalog[] = [
  { title: "Trending Videos", filter: "browse/videos/trending" },
  { title: "Recent Videos", filter: "browse/videos/recent" },
  { title: "Popular Videos", filter: "browse/videos/popular" },
  { title: "Long Videos", filter: "browse/videos/duration/long" },
  { title: "By Celeb", filter: "browse/videos/sortedceleb" },
  { title: "Trending Celebs", filter: "browse/celebs/trending" },
];
