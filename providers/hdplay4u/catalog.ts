import { Catalog } from "../types";

const GENRE_FILTERS = [
  "action",
  "adventure",
  "comedy",
  "crime",
  "drama",
  "mystery",
  "romance",
  "thriller",
].map((value) => ({ label: value.charAt(0).toUpperCase() + value.slice(1), value }));

const LANGUAGE_FILTERS = [
  { label: "Hindi", value: "hi" },
  { label: "English", value: "en" },
  { label: "Tamil", value: "ta" },
  { label: "Telugu", value: "te" },
  { label: "Malayalam", value: "ml" },
  { label: "Kannada", value: "kn" },
  { label: "Japanese", value: "ja" },
  { label: "Korean", value: "ko" },
  { label: "Bengali", value: "bn" },
  { label: "Marathi", value: "mr" },
  { label: "Punjabi", value: "pa" },
];

export const catalog: Catalog[] = [
  {
    title: "Latest Releases",
    filter: "/?cat=latest",
    filters: {
      contentType: ["all", "movie", "series"],
      genre: GENRE_FILTERS,
      language: LANGUAGE_FILTERS,
    },
  },
  {
    title: "Movies",
    filter: "/?type=movie",
    filters: { genre: GENRE_FILTERS, language: LANGUAGE_FILTERS },
  },
  {
    title: "Web Series",
    filter: "/?type=series",
    filters: { genre: GENRE_FILTERS, language: LANGUAGE_FILTERS },
  },
  { title: "Hollywood", filter: "/?industry=hollywood" },
  { title: "Bollywood", filter: "/?industry=bollywood" },
  { title: "South Indian", filter: "/?tag=south" },
  { title: "Netflix", filter: "/?tag=netflix" },
  { title: "Prime Video", filter: "/?tag=prime-video" },
  { title: "JioHotstar", filter: "/?tag=jiohotstar" },
  { title: "Korean", filter: "/?industry=korean" },
  { title: "British", filter: "/?industry=british" },
  { title: "Japanese", filter: "/?industry=japanese" },
  { title: "Chinese", filter: "/?industry=chinese" },
  { title: "Bengali", filter: "/?industry=bengali" },
];

export const genres: Catalog[] = [
  { title: "Action", filter: "/?genre=action" },
  { title: "Adventure", filter: "/?genre=adventure" },
  { title: "Comedy", filter: "/?genre=comedy" },
  { title: "Crime", filter: "/?genre=crime" },
  { title: "Drama", filter: "/?genre=drama" },
  { title: "Mystery", filter: "/?genre=mystery" },
  { title: "Romance", filter: "/?genre=romance" },
  { title: "Thriller", filter: "/?genre=thriller" },
  { title: "Hindi Audio", filter: "/?lang=hi" },
  { title: "English Audio", filter: "/?lang=en" },
  { title: "Tamil Audio", filter: "/?lang=ta" },
  { title: "Telugu Audio", filter: "/?lang=te" },
  { title: "Malayalam Audio", filter: "/?lang=ml" },
  { title: "Kannada Audio", filter: "/?lang=kn" },
  { title: "Korean Audio", filter: "/?lang=ko" },
  { title: "Japanese Audio", filter: "/?lang=ja" },
  { title: "Zee5", filter: "/?tag=zee5" },
  { title: "SonyLIV", filter: "/?tag=sonyliv" },
  { title: "Apple TV+", filter: "/?tag=apple-tv" },
  { title: "Aha", filter: "/?tag=aha" },
  { title: "Sun NXT", filter: "/?tag=sun-nxt" },
];
