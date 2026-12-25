import { Catalog } from "../types";

const GENRE_OPTIONS = [
  "Action",
  "Adventure",
  "Animation",
  "Biography",
  "Comedy",
  "Crime",
  "Documentary",
  "Drama",
  "Family",
  "Fantasy",
  "History",
  "Horror",
  "Mystery",
  "Romance",
  "Sci-Fi",
  "Thriller",
  "War",
].map((g) => ({ label: g, value: g }));

export const catalog: Catalog[] = [
  {
    title: "Popular Movies",
    filter: "/top/catalog/movie/top.json",
    filters: { genre: GENRE_OPTIONS },
  },
  {
    title: "Popular TV Shows",
    filter: "/top/catalog/series/top.json",
    filters: { genre: GENRE_OPTIONS },
  },
  {
    title: "Featured Movies",
    filter: "/imdbRating/catalog/movie/imdbRating.json",
    filters: { genre: GENRE_OPTIONS },
  },
  {
    title: "Featured TV Shows",
    filter: "/imdbRating/catalog/series/imdbRating.json",
    filters: { genre: GENRE_OPTIONS },
  },
  {
    title: "New Movies",
    filter: "/year/catalog/movie/year.json",
  },
  {
    title: "New TV Shows",
    filter: "/year/catalog/series/year.json",
  },
];

export const genres: Catalog[] = [
  { title: "Action Movies", filter: "/top/catalog/movie/top/genre=Action.json" },
  { title: "Action Series", filter: "/top/catalog/series/top/genre=Action.json" },
  { title: "Adventure", filter: "/top/catalog/movie/top/genre=Adventure.json" },
  { title: "Animation", filter: "/top/catalog/movie/top/genre=Animation.json" },
  { title: "Comedy", filter: "/top/catalog/movie/top/genre=Comedy.json" },
  { title: "Crime", filter: "/top/catalog/series/top/genre=Crime.json" },
  { title: "Drama", filter: "/top/catalog/movie/top/genre=Drama.json" },
  { title: "Fantasy", filter: "/top/catalog/movie/top/genre=Fantasy.json" },
  { title: "Horror", filter: "/top/catalog/movie/top/genre=Horror.json" },
  { title: "Mystery", filter: "/top/catalog/series/top/genre=Mystery.json" },
  { title: "Romance", filter: "/top/catalog/movie/top/genre=Romance.json" },
  { title: "Sci-Fi", filter: "/top/catalog/movie/top/genre=Sci-Fi.json" },
  { title: "Thriller", filter: "/top/catalog/movie/top/genre=Thriller.json" },
  { title: "Documentary", filter: "/top/catalog/movie/top/genre=Documentary.json" },
];
