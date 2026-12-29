import type { Catalog } from "../../providers/types";

export const catalog: Catalog[] = [
  { title: "New Videos", filter: "https://sxyprn.com/new.html?page=" },
  { title: "Trending", filter: "https://sxyprn.com/new.html?sm=trending&page=" },
  { title: "Most Viewed", filter: "https://sxyprn.com/new.html?sm=views&page=" },
  { title: "Popular - Day", filter: "https://sxyprn.com/popular/top-viewed.html?p=day" },
  { title: "Popular - Week", filter: "https://sxyprn.com/popular/top-viewed.html" },
  { title: "Popular - Month", filter: "https://sxyprn.com/popular/top-viewed.html?p=month" },
  { title: "Popular - All Time", filter: "https://sxyprn.com/popular/top-viewed.html?p=all" },
];

export const genres: Catalog[] = [];
