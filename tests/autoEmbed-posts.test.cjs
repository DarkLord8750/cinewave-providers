const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const { transformSync } = require("esbuild");

function loadTs(relPath, deps = {}) {
  const file = path.join(__dirname, "..", relPath);
  const code = transformSync(fs.readFileSync(file, "utf8"), {
    loader: "ts",
    format: "cjs",
  }).code;
  const mod = { exports: {} };
  new Function("module", "exports", "require", code)(mod, mod.exports, (key) => {
    if (key in deps) return deps[key];
    throw new Error("Unexpected import: " + key);
  });
  return mod.exports;
}

const http = loadTs("providers/http.ts");
const html = loadTs("providers/html.ts");
const { getPosts, getSearchPosts } = loadTs("providers/autoEmbed/posts.ts", {
  "../http": http,
  "../html": html,
});

test("autoEmbed getPosts supports pagination skip, genre filter, and rich Post metadata", async () => {
  const seenUrls = [];
  const ctx = {
    commonHeaders: { "User-Agent": "CineWaveTest/1.0" },
    axios: {
      get: async (url) => {
        seenUrls.push(url);
        return {
          data: {
            metas: [
              {
                id: "tt1234567",
                type: "movie",
                name: "Test Movie",
                poster: "https://images.example/p.jpg",
                background: "https://images.example/bg.jpg",
                description: "Desc",
                genres: ["Action"],
                imdbRating: "8.2",
                releaseInfo: "2024",
              },
            ],
          },
        };
      },
    },
  };

  const posts = await getPosts({
    filter: "/top/catalog/movie/top.json",
    page: 2,
    filters: { genre: "Action" },
    providerValue: "autoEmbed",
    signal: new AbortController().signal,
    providerContext: ctx,
  });

  assert.equal(seenUrls[0], "https://cinemeta-catalogs.strem.io/top/catalog/movie/top/genre=Action&skip=50.json");
  assert.equal(posts.length, 1);
  assert.equal(posts[0].ids.imdb, "tt1234567");
  assert.equal(posts[0].year, 2024);
  assert.equal(posts[0].rating, 8.2);
  assert.deepEqual(posts[0].genres, ["Action"]);
  assert.equal(posts[0].background, "https://images.example/bg.jpg");
});

test("autoEmbed getSearchPosts queries series and movie in parallel and deduplicates", async () => {
  const ctx = {
    commonHeaders: { "User-Agent": "CineWaveTest/1.0" },
    axios: {
      get: async (url) => {
        if (url.includes("/series/")) {
          return { data: { metas: [{ id: "tt1", type: "series", name: "Show", poster: "https://img/1.jpg" }] } };
        }
        return {
          data: {
            metas: [
              { id: "tt1", type: "series", name: "Show Dup", poster: "https://img/1.jpg" },
              { id: "tt2", type: "movie", name: "Film", poster: "https://img/2.jpg" },
            ],
          },
        };
      },
    },
  };

  const results = await getSearchPosts({
    searchQuery: "test & film",
    page: 1,
    providerValue: "autoEmbed",
    signal: new AbortController().signal,
    providerContext: ctx,
  });
  assert.equal(results.length, 2);
  assert.deepEqual(results.map((r) => r.id), ["tt1", "tt2"]);
});
