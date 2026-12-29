import { Catalog } from "../../providers/types";

export const catalog: Catalog[] = [
  { title: "Latest", filter: "/videos.php?p=%d&s=l" },
  { title: "Popular Last Day", filter: "/videos.php?p=%d&s=pd" },
  { title: "Top Rated (Day)", filter: "/videos.php?p=%d&s=bd" },
  { title: "Popular Last Week", filter: "/videos.php?p=%d&s=pw" },
  { title: "Top Rated (Week)", filter: "/videos.php?p=%d&s=bw" },
  { title: "Popular Last Month", filter: "/videos.php?p=%d&s=pm" },
  { title: "Top Rated (Month)", filter: "/videos.php?p=%d&s=bm" },
];
