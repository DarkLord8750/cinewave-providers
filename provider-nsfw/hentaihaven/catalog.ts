import type { Catalog } from "../../providers/types";

export const catalog: Catalog[] = [
  { title: "Featured", filter: "home" },
  { title: "Latest", filter: "/?s=&post_type=wp-manga&m_orderby=latest" },
  { title: "Trending", filter: "/?s=&post_type=wp-manga&m_orderby=trending" },
  { title: "Most Viewed", filter: "/?s=&post_type=wp-manga&m_orderby=views" },
];
