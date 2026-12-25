const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const { transformSync } = require("esbuild");
const cheerio = require("cheerio");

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

const commonHeaders = { "User-Agent": "CineWaveTest/1.0" };

const sampleCatalogHtml = `
<html><body>
  <article class="poster-card" data-title="Sample Movie" data-year="2025" data-quality="1080p">
    <a class="poster-link" href="/watch/tt1234567" aria-label="Sample Movie">
      <img src="https://image.tmdb.org/t/p/w500/sample.jpg" alt="Sample Movie">
      <span class="poster-name">Sample Movie</span>
      <span class="poster-sub">2025</span>
    </a>
  </article>
  <article class="poster-card" data-title="Sample Movie" data-year="2025" data-quality="1080p">
    <a class="poster-link" href="/watch/tt1234567" aria-label="Sample Movie">
      <img src="https://image.tmdb.org/t/p/w500/sample.jpg" alt="Sample Movie">
    </a>
  </article>
  <article class="poster-card" data-title="Sample Series" data-year="2024" data-quality="720p">
    <a class="poster-link" href="/series/tt7654321" aria-label="Sample Series">
      <img src="https://image.tmdb.org/t/p/w500/series.jpg" alt="Sample Series">
      <span class="poster-name">Sample Series</span>
    </a>
  </article>
  <a href="/?type=movie&page=2">2</a>
</body></html>
`;

const sampleMovieHtml = `
<html><head><script>
window.__PA_PLAY__ = {"ok":true,"item":{"imdb_id":"tt1234567","tmdb_id":999,"title":"Sample Movie","overview":"A test movie.","poster":"https://image.tmdb.org/t/p/w500/sample.jpg","landscape":"https://image.tmdb.org/t/p/w1280/sample-bg.jpg","categories":["Action"],"cast":["Actor A"],"vote_average":8.1,"release_date":"2025-01-01","qualities":[{"label":"1080p"}]},"k":{"v":2,"s":"abc","c":"def","m":150000,"b":"opaque"}};
</script></head><body></body></html>
`;

test("getPosts parses deduplicated movie and series cards and stops past last page", async () => {
  const { getPosts } = loadTs("providers/hdplay4u/posts.ts", {
    "../getBaseUrl": { getBaseUrl: async () => "https://hdplay4u.net" },
    "../providerErrors": { throwProviderError: (_p, _o, e) => { throw e; } },
  });

  const ctx = {
    cheerio,
    commonHeaders,
    axios: { get: async () => ({ data: sampleCatalogHtml }) },
  };

  const page1 = await getPosts({
    filter: "/?type=movie",
    page: 1,
    providerValue: "hdplay4u",
    signal: new AbortController().signal,
    providerContext: ctx,
  });
  assert.equal(page1.length, 2);
  assert.equal(page1[0].type, "movie");
  assert.equal(page1[0].ids.imdb, "tt1234567");
  assert.equal(page1[0].year, 2025);
  assert.equal(page1[0].tag, "1080P");
  assert.equal(page1[1].type, "series");
  assert.equal(page1[1].link, "https://hdplay4u.net/series/tt7654321");

  const page5 = await getPosts({
    filter: "/?type=movie",
    page: 5,
    providerValue: "hdplay4u",
    signal: new AbortController().signal,
    providerContext: ctx,
  });
  assert.deepEqual(page5, []);
});

test("getSearchPosts handles UTF-8 BOM JSON and empty/malformed responses", async () => {
  const { getSearchPosts } = loadTs("providers/hdplay4u/posts.ts", {
    "../getBaseUrl": { getBaseUrl: async () => "https://hdplay4u.net" },
    "../providerErrors": { throwProviderError: (_p, _o, e) => { throw e; } },
  });

  const bomJson =
    "\uFEFF" +
    JSON.stringify({
      ok: true,
      pages: 1,
      items: [
        {
          imdb: "tt1234567",
          tmdb_id: 999,
          media_type: "movie",
          title: "Avengers Test",
          poster_url: "https://image.tmdb.org/t/p/w500/p.jpg",
          backdrop: "https://image.tmdb.org/t/p/w1280/b.jpg",
          watch: "/watch/tt1234567",
          quality: "1080p",
          genre_names: ["Action"],
          vote: 7.9,
        },
      ],
    });

  const results = await getSearchPosts({
    searchQuery: "avengers test",
    page: 1,
    providerValue: "hdplay4u",
    signal: new AbortController().signal,
    providerContext: {
      cheerio,
      commonHeaders,
      axios: { get: async () => ({ data: bomJson }) },
    },
  });
  assert.equal(results.length, 1);
  assert.equal(results[0].ids.tmdb, 999);
  assert.equal(results[0].ids.imdb, "tt1234567");

  const empty = await getSearchPosts({
    searchQuery: "none",
    page: 1,
    providerValue: "hdplay4u",
    signal: new AbortController().signal,
    providerContext: {
      cheerio,
      commonHeaders,
      axios: { get: async () => ({ data: "<html>error</html>" }) },
    },
  });
  assert.deepEqual(empty, []);
});

test("getMeta extracts movie and series metadata into autoEmbed-compatible stream payloads", async () => {
  const { getMeta } = loadTs("providers/hdplay4u/meta.ts", {
    "../getCinemetaMeta": {
      getCinemetaMeta: async (id, type) => {
        if (type === "series") {
          return {
            imdb_id: id,
            name: "Dark",
            type: "series",
            moviedb_id: 70523,
            year: 2017,
            videos: [
              { season: 1, episode: 1, name: "Secrets", overview: "Pilot" },
            ],
          };
        }
        return null;
      },
      applyCinemetaMeta: (info, meta) => (meta ? { ...info, title: meta.name, tmdbId: String(meta.moviedb_id) } : info),
      formatEpisodeTitle: (ep, name) => (name ? `${ep}. ${name}` : `Episode ${ep}`),
      enrichCinemetaEpisodes: (eps) => eps,
    },
    "../theintrodb": {
      enrichEpisodesWithSkipTimings: async (eps) => eps,
    },
    "../tracking": {
      toValidSeason: (v) => (Number.isInteger(Number(v)) && Number(v) >= 0 ? Number(v) : undefined),
      toValidEpisode: (v) => (Number.isInteger(Number(v)) && Number(v) >= 1 ? Number(v) : undefined),
    },
    "../providerErrors": { throwProviderError: (_p, _o, e) => { throw e; } },
    "./posts": { resolveBaseUrl: async () => "https://hdplay4u.net" },
  });

  const movieMeta = await getMeta({
    link: "https://hdplay4u.net/watch/tt1234567",
    providerContext: {
      cheerio,
      commonHeaders,
      axios: { get: async () => ({ data: sampleMovieHtml }) },
    },
  });
  assert.equal(movieMeta.type, "movie");
  assert.equal(movieMeta.imdbId, "tt1234567");
  assert.equal(movieMeta.tmdbId, "999");
  const moviePayload = JSON.parse(movieMeta.linkList[0].directLinks[0].link);
  assert.equal(moviePayload.imdbId, "tt1234567");
  assert.equal(moviePayload.tmdbId, "999");
  assert.equal(moviePayload.type, "movie");

  const seriesMeta = await getMeta({
    link: "https://hdplay4u.net/series/tt5753856",
    providerContext: {
      cheerio,
      commonHeaders,
      axios: { get: async () => ({ data: "<html></html>" }) },
    },
  });
  assert.equal(seriesMeta.type, "series");
  assert.equal(seriesMeta.linkList[0].seasonNumber, 1);
  const epPayload = JSON.parse(seriesMeta.linkList[0].directLinks[0].link);
  assert.equal(epPayload.imdbId, "tt5753856");
  assert.equal(epPayload.season, "1");
  assert.equal(epPayload.episode, "1");
});
