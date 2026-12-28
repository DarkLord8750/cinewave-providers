import { Catalog } from "../types";

export const catalog: Catalog[] = [
  { title: "Netflix: All Home Trays", filter: "nmv2:nf:all" },
  { title: "Netflix: Top 10 Movies", filter: "nmv2:nf:all:match:top 10 movies" },
  { title: "Netflix: Top 10 Series", filter: "nmv2:nf:all:match:top 10 series" },
  { title: "Netflix: Movies", filter: "nmv2:nf:movie" },
  { title: "Netflix: Series & Shows", filter: "nmv2:nf:show" },
  {
    title: "Netflix: Indian & Hindi",
    filter: "nmv2:nf:all:match:hindi|indian|south indian|tamil|malayalam",
  },
  {
    title: "Netflix: Anime & Animation",
    filter: "nmv2:nf:all:match:anime|animation",
  },
  { title: "Prime Video: All Home Trays", filter: "nmv2:pv:all" },
  {
    title: "Prime Video: Top 10 Movies",
    filter: "nmv2:pv:all:match:top 10 movies",
  },
  {
    title: "Prime Video: Top 10 Series",
    filter: "nmv2:pv:all:match:top 10 series",
  },
  { title: "Prime Video: Movies", filter: "nmv2:pv:movie" },
  { title: "Prime Video: Series & Shows", filter: "nmv2:pv:show" },
  {
    title: "Prime Video: Originals",
    filter: "nmv2:pv:all:match:originals",
  },
  { title: "Disney+ Hotstar: All Home Trays", filter: "nmv2:hs:all" },
  {
    title: "Disney+ Hotstar: Hotstar Specials",
    filter: "nmv2:hs:all:match:hotstar specials",
  },
  {
    title: "Disney+ Hotstar: Marvel & Korean",
    filter: "nmv2:hs:all:match:marvel|korean",
  },
];

export const genres: Catalog[] = [
  { title: "Action", filter: "nmv2:search:action" },
  { title: "Comedy", filter: "nmv2:search:comedy" },
  { title: "Drama", filter: "nmv2:search:drama" },
  { title: "Horror", filter: "nmv2:search:horror" },
  { title: "Thriller", filter: "nmv2:search:thriller" },
  { title: "Crime", filter: "nmv2:search:crime" },
  { title: "Romance", filter: "nmv2:search:romance" },
  { title: "Sci-Fi", filter: "nmv2:search:sci-fi" },
  { title: "Mystery", filter: "nmv2:search:mystery" },
  { title: "Anime", filter: "nmv2:search:anime" },
  { title: "Hindi", filter: "nmv2:search:hindi" },
  { title: "Tamil", filter: "nmv2:search:tamil" },
  { title: "Telugu", filter: "nmv2:search:telugu" },
  { title: "Malayalam", filter: "nmv2:search:malayalam" },
  { title: "Korean", filter: "nmv2:search:korean" },
  { title: "Documentary", filter: "nmv2:search:documentary" },
];
