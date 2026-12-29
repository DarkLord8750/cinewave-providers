import type { Catalog } from "../../providers/types";

export const catalog: Catalog[] = [
  { title: "Featured", filter: "featured" },
  { title: "Recently Added", filter: "new" },
  { title: "New Releases", filter: "release" },
  { title: "Trending Today", filter: "today-hot" },
  { title: "Trending This Week", filter: "weekly-hot" },
  { title: "Trending This Month", filter: "monthly-hot" },
  { title: "English Subtitles", filter: "english-subtitle" },
];
export const genres: Catalog[] = [
  { title: "Uncensored", filter: "search:uncensored" },
  { title: "Amateur", filter: "search:amateur" },
  { title: "VR", filter: "search:vr" },
  { title: "4K", filter: "search:4k" },
  { title: "Drama", filter: "search:drama" },
  { title: "Massage", filter: "search:massage" },
  { title: "Office", filter: "search:office" },
  { title: "Cosplay", filter: "search:cosplay" },
  { title: "Romance", filter: "search:romance" },
  { title: "Omnibus", filter: "search:omnibus" },
];
