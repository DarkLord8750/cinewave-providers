import type { Catalog } from "../../providers/types";

export const catalog: Catalog[] = [
  { title: "Latest", filter: "onlyfans-videos/%d/" },
  {
    title: "Most Viewed (This Week)",
    filter: "onlyfans-videos/%d/?p=video_viewed&post_date_from=7",
  },
  { title: "Roleplay", filter: "categories/roleplay-fantasy/%d/" },
  { title: "Pornstars", filter: "categories/pornstar/%d/" },
  {
    title: "Most Viewed (Month)",
    filter: "onlyfans-videos/%d/?p=video_viewed&post_date_from=30",
  },
  {
    title: "Most Viewed (All Time)",
    filter: "onlyfans-videos/%d/?p=video_viewed",
  },
];
