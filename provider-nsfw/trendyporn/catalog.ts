import type { Catalog } from "../../providers/types";

export const catalog: Catalog[] = [
  { title: "Home", filter: "" },
  { title: "Most Recent", filter: "most-recent/" },
  { title: "Most Viewed (Day)", filter: "most-viewed/day/" },
  { title: "OnlyFans", filter: "tag/onlyfans/" },
  { title: "Most Viewed (Week)", filter: "most-viewed/week/" },
  { title: "Most Viewed (Month)", filter: "most-viewed/month/" },
  { title: "Most Viewed (All Time)", filter: "most-viewed/" },
  { title: "Random", filter: "random/" },
];
