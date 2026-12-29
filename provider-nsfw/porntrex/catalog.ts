import { Catalog } from "../../providers/types";

export const catalog: Catalog[] = [
  { title: "Latest Videos", filter: "latest-updates" },
  {
    title: "Most Popular Daily",
    filter: "most-popular/daily/?mode=async&function=get_block&block_id=list_videos_common_videos_list_norm&sort_by=video_viewed_today&from4=",
  },
  {
    title: "Top Rated Daily",
    filter: "top-rated/daily/?mode=async&function=get_block&block_id=list_videos_common_videos_list_norm&sort_by=rating_today&from4=",
  },
  {
    title: "Most Popular Weekly",
    filter: "most-popular/weekly/?mode=async&function=get_block&block_id=list_videos_common_videos_list_norm&sort_by=video_viewed_week&from4=",
  },
  {
    title: "Top Rated Weekly",
    filter: "top-rated/weekly/?mode=async&function=get_block&block_id=list_videos_common_videos_list_norm&sort_by=rating_week&from4=",
  },
  {
    title: "Most Popular Monthly",
    filter: "most-popular/monthly/?mode=async&function=get_block&block_id=list_videos_common_videos_list_norm&sort_by=video_viewed_month&from4=",
  },
  {
    title: "Top Rated Monthly",
    filter: "top-rated/monthly/?mode=async&function=get_block&block_id=list_videos_common_videos_list_norm&sort_by=rating_month&from4=",
  },
  {
    title: "Most Popular All Time",
    filter: "most-popular/?mode=async&function=get_block&block_id=list_videos_common_videos_list_norm&sort_by=video_viewed&from4=",
  },
  {
    title: "Top Rated All Time",
    filter: "top-rated/?mode=async&function=get_block&block_id=list_videos_common_videos_list_norm&sort_by=rating&from4=",
  },
];
